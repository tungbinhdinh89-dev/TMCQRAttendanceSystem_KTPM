import test from "node:test"
import assert from "node:assert/strict"
import { generateKeyPairSync, randomUUID } from "node:crypto"
import { DataSource } from "typeorm"
import { Test } from "@nestjs/testing"
import { databaseEntities } from "../dist/platform/infrastructure/database/entities.js"
import { seedDemoData, demoIds as ids } from "../dist/platform/infrastructure/database/seeds/demo-seed-data.js"
import { QrService } from "../dist/modules/eqr/application/qr.service.js"
import { WebScannerService } from "../dist/modules/gate/application/web-scanner.service.js"
import { WebScannerController } from "../dist/modules/gate/presentation/web-scanner.controller.js"
import { DemoAttendanceRecorder } from "../dist/modules/att/application/demo-attendance-recorder.js"
import { AuditService } from "../dist/modules/iam/application/audit.service.js"
import { AuthService } from "../dist/modules/iam/application/auth.service.js"
import { AttendanceHistoryService } from "../dist/modules/att/application/attendance-history.service.js"
import { AttendanceHistoryController } from "../dist/modules/att/presentation/attendance-history.controller.js"
import { GateHistoryService } from "../dist/modules/gate/application/gate-history.service.js"
import { GateHistoryController } from "../dist/modules/gate/presentation/gate-history.controller.js"

// Deliberately opt-in: never reads DATABASE_URL or the user's .env.
const url = process.env.ASSIGNMENT_TEST_DATABASE_URL
test("factory assignment: real PostgreSQL factory, validity, scope and atomicity regression", { skip: !url }, async t => {
  const target = new URL(url)
  assert.ok(["127.0.0.1", "localhost"].includes(target.hostname))
  assert.equal(target.port, "55423")
  assert.equal(target.pathname, "/tmc_assignment_123_test", "Only the explicitly disposable ticket database is permitted")
  const ds = new DataSource({ type: "postgres", url, entities: databaseEntities, migrations: [new URL("../dist/platform/infrastructure/database/migrations/*.js", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")], synchronize: false, migrationsRun: false, logging: false })
  await ds.initialize()
  t.after(() => ds.destroy())
  await ds.runMigrations()
  process.env.DEMO_PASSWORD = "Isolated-test-fixture-only"
  process.env.DEMO_STATION_SECRET = "Isolated-test-station-only"
  process.env.QR_KEY_ID = `qr-test-${randomUUID()}`
  process.env.QR_PRIVATE_KEY_PEM = generateKeyPairSync("ed25519").privateKey.export({ type: "pkcs8", format: "pem" }).toString()
  await ds.transaction(m => seedDemoData(m))
  const emp = { userId: ids.users[0], employeeId: ids.employees[0], roles: [{ code: "EMP", scopeType: "SELF", permissions: ["attendance:read"] }] }
  const hr = { userId: ids.users[1], employeeId: ids.employees[1], roles: [{ code: "HR", scopeType: "GLOBAL", permissions: ["attendance:read"] }] }
  const sec = { userId: ids.users[3], employeeId: ids.employees[3], roles: [{ code: "SEC", scopeType: "GLOBAL", permissions: ["access:decide"] }] }
  const audit = new AuditService(ds), qr = new QrService(ds, audit)
  let failRecord = false, failAudit = false
  const recorder = new DemoAttendanceRecorder()
  const scanner = new WebScannerService(ds, qr, { findByAttempt: (...a) => recorder.findByAttempt(...a), recent: (...a) => recorder.recent(...a), record: async (manager,input) => {
    if(!failRecord)return recorder.record(manager,input)
    const save=manager.save.bind(manager)
    // Inject only at revision persistence: the event and token redemption were already inserted.
    manager.save=async entity=>{if(entity.constructor.name==="AttendanceEventRevisionOrmEntity")throw Error("Controlled revision write failure");return save(entity)}
    try{return await recorder.record(manager,input)}finally{manager.save=save}
  } }, { write: async (...a) => { if (failAudit) throw Error("Controlled ticket-123 audit failure"); return audit.write(...a) } })
  let actor = sec
  const module = await Test.createTestingModule({ controllers: [WebScannerController, AttendanceHistoryController, GateHistoryController], providers: [{ provide: WebScannerService, useValue: scanner }, { provide: AttendanceHistoryService, useValue: new AttendanceHistoryService(ds) }, { provide: GateHistoryService, useValue: new GateHistoryService(ds) }, { provide: AuthService, useValue: { me: async () => actor, verifyRequestOrigin: async () => {} } }] }).compile()
  const app = module.createNestApplication(); app.setGlobalPrefix("api"); app.useLogger(false)
  await app.listen(0, "127.0.0.1"); t.after(() => app.close())
  const base = await app.getUrl()
  const send = async (station, input) => {
    const response = await fetch(`${base}/api/scanner/stations/${station}/scans`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input) })
    return { status: response.status, data: await response.json() }
  }
  const fresh = async () => { await qr.provision(hr, emp.employeeId, { reason: "Isolated integration fixture", regenerate: true }); return qr.issue(emp) }
  const counts = async tokenId => (await ds.query(`SELECT (SELECT COUNT(*)::int FROM qr_redemptions WHERE token_id=$1) AS redemptions, (SELECT COUNT(*)::int FROM access_attempts WHERE qr_token_id=$1 AND decision='ALLOW') AS allowed, (SELECT COUNT(*)::int FROM attendance_events e JOIN access_attempts a ON a.id=e.access_attempt_id WHERE a.qr_token_id=$1) AS events`, [tokenId]))[0]
  const bdAssignment = "00000000-0000-4000-8000-000000000801", laAssignment = "00000000-0000-4000-8000-000000000802"
  await ds.query("UPDATE attendance_event_revisions SET occurred_at=NOW()-INTERVAL '1 hour'")
  await ds.query("UPDATE employee_assignments SET valid_from=CASE WHEN factory_id=$2 THEN NOW()-INTERVAL '2 days' ELSE NOW()-INTERVAL '1 day' END WHERE employee_id=$1", [emp.employeeId, ids.factories.bd])
  const [legacy] = await ds.query("SELECT id,factory_id FROM employee_assignments WHERE employee_id=$1 AND valid_from<=NOW() AND (valid_to IS NULL OR valid_to>NOW()) ORDER BY valid_from DESC LIMIT 1", [emp.employeeId])
  assert.equal(legacy.factory_id, ids.factories.la)
  const snapshots=[]
  for (const [station,factory] of [[ids.stations.bdIn,ids.factories.bd],[ids.stations.bdOut,ids.factories.bd],[ids.stations.laIn,ids.factories.la],[ids.stations.laOut,ids.factories.la]]) {
    const code=await fresh(), response=await send(station,{eventId:randomUUID(),token:code.token})
    assert.equal(response.data.decision,"ALLOW")
    const [row]=await ds.query("SELECT r.activity_factory_id,a.factory_id,a.id AS assignment_id,r.direction FROM attendance_events e JOIN attendance_event_revisions r ON r.event_id=e.id AND r.revision_no=e.current_revision_no JOIN employee_assignments a ON a.id=r.organization_assignment_id WHERE e.id=$1",[response.data.attendanceEventId])
    assert.equal(row.activity_factory_id,factory);assert.equal(row.factory_id,factory);snapshots.push(row)
  }
  t.diagnostic(JSON.stringify({scenario:"legacy-query-vs-corrected-scans",legacyFactory:legacy.factory_id,bdStationFactory:ids.factories.bd,snapshots}))
  const [beforeDirect] = await ds.query("SELECT COUNT(*)::int AS n FROM attendance_events")
  for(const change of [{factoryId:ids.factories.la},{employeeId:ids.employees[1]},{occurredAt:new Date("2020-01-01T00:00:00Z")}]){
    await assert.rejects(ds.transaction(m=>recorder.record(m,{employeeId:emp.employeeId,attemptId:randomUUID(),sourceId:`direct:${randomUUID()}`,factoryId:ids.factories.bd,direction:"IN",occurredAt:new Date(),actorUserId:hr.userId,assignmentId:bdAssignment,...change})),e=>e.getStatus()===409 && e.getResponse().code==="ATTENDANCE_ASSIGNMENT_INVALID")
  }
  assert.equal((await ds.query("SELECT COUNT(*)::int AS n FROM attendance_events"))[0].n,beforeDirect.n)
  t.diagnostic(JSON.stringify({scenario:"recorder-invariant",wrongFactory:"409",wrongEmployee:"409",invalidTime:"409",newEvents:0}))
  // Fix application time, not device time, to prove exact half-open validity boundaries.
  const OriginalBoundaryDate=Date, boundary=Math.floor(Date.now()/1000)*1000+10000
  await ds.query("UPDATE employee_assignments SET valid_from=$2,valid_to=$3 WHERE id=$1",[laAssignment,new Date(boundary),new Date(boundary+1000)])
  for(const [offset,expected] of [[-1,"EMPLOYEE_ASSIGNMENT_REQUIRED"],[0,null],[1000,"EMPLOYEE_ASSIGNMENT_REQUIRED"]]){
    const code=await fresh(), fixed=boundary+offset
    globalThis.Date=class extends OriginalBoundaryDate{constructor(...a){super(...(a.length?a:[fixed]))}static now(){return fixed}}
    let response
    try{response=await send(ids.stations.laIn,{eventId:randomUUID(),token:code.token})}finally{globalThis.Date=OriginalBoundaryDate}
    // Remove rapid-scan interference inside this disposable fixture only.
    if(offset===0 && response.data.reasonCode==="DEMO_DUPLICATE_SCAN"){
      await ds.query("UPDATE attendance_event_revisions SET occurred_at=occurred_at-INTERVAL '1 hour'")
      globalThis.Date=class extends OriginalBoundaryDate{constructor(...a){super(...(a.length?a:[fixed]))}static now(){return fixed}}
      try{response=await send(ids.stations.laIn,{eventId:randomUUID(),token:code.token})}finally{globalThis.Date=OriginalBoundaryDate}
    }
    assert.equal(response.data.reasonCode,expected)
    if(expected)assert.deepEqual(await counts(code.tokenId),{redemptions:0,allowed:0,events:0})
  }
  await ds.query("UPDATE employee_assignments SET valid_from=NOW()-INTERVAL '1 day',valid_to=NULL WHERE id=$1",[laAssignment])
  // Recorded assignment remains the source of organizational scope after a later transfer.
  const history=new AttendanceHistoryService(ds), bdRole=(code,scopeType="FACTORY",extra={})=>({...emp,roles:[{code,scopeType,factoryId:ids.factories.bd,permissions:["attendance:read"],...extra}]})
  for(const identity of [bdRole("HR"),bdRole("HR","DEPARTMENT",{departmentId:ids.departments.bdProd}),bdRole("HR","TEAM",{teamId:ids.teams.bdA}),bdRole("SUP","TEAM",{teamId:ids.teams.bdA})]){
    const page=await history.history(identity,{pageSize:"100"});assert.ok(page.items.length>=2);assert.ok(page.items.every(r=>r.factoryId===ids.factories.bd))
  }
  const wrongTeam=await history.history(bdRole("SUP","TEAM",{teamId:ids.teams.laA}),{});assert.equal(wrongTeam.total,0)
  assert.equal((await history.history({...emp,employeeId:ids.employees[5]},{})).total,0)
  actor=emp;assert.equal((await fetch(`${base}/api/attendance/history`)).status,200)
  for(const role of ["SEC","EXE","ADM"]){actor=bdRole(role);assert.equal((await fetch(`${base}/api/attendance/history`)).status,403)}
  actor={...sec,roles:[{code:"SEC",scopeType:"FACTORY",factoryId:ids.factories.bd,permissions:["access:decide"]}]}
  const gateResponse=await fetch(`${base}/api/gate/history`),gatePage=await gateResponse.json();assert.equal(gateResponse.status,200);assert.ok(gatePage.items.every(r=>r.factoryId===ids.factories.bd))
  actor=bdRole("EXE");const summary=await fetch(`${base}/api/attendance/summary`);assert.equal(summary.status,200);assert.ok((await summary.json()).items.every(r=>!("employeeId"in r)))
  const beforeTransfer=await history.history(bdRole("SUP","TEAM",{teamId:ids.teams.bdA}),{})
  await ds.query("UPDATE employee_assignments SET valid_to=NOW() WHERE id=$1",[bdAssignment])
  const newTeam=randomUUID(),newAssignment=randomUUID()
  await ds.query("INSERT INTO teams(id,department_id,code,name,is_active) VALUES($1,$2,$3,'Isolated later team',true)",[newTeam,ids.departments.bdProd,`T-${newTeam.slice(0,8)}`])
  await ds.query("INSERT INTO employee_assignments(id,employee_id,factory_id,department_id,team_id,valid_from,assigned_by_user_id) VALUES($1,$2,$3,$4,$5,NOW(),$6)",[newAssignment,emp.employeeId,ids.factories.bd,ids.departments.bdProd,newTeam,hr.userId])
  const afterTransfer=await history.history(bdRole("SUP","TEAM",{teamId:ids.teams.bdA}),{});assert.equal(afterTransfer.total,beforeTransfer.total)
  assert.equal((await history.history(bdRole("SUP","TEAM",{teamId:newTeam}),{})).total,0)
  await ds.query("UPDATE employee_assignments SET valid_to=NOW() WHERE id=$1",[newAssignment])
  await ds.query("UPDATE employee_assignments SET valid_to=NULL WHERE id=$1",[bdAssignment]);actor=sec
  t.diagnostic(JSON.stringify({scenario:"validity-and-history-scope",validityOffsets:[-1,0,1000],hrFactoryDepartmentTeam:"PASS",supTeam:"PASS",wrongTeamTotal:0,empSelf:"PASS",secGateOnly:"PASS",exeAggregateOnly:"PASS",admNoHR:"PASS",historicalSnapshotStable:true}))
  await ds.query("UPDATE attendance_event_revisions SET occurred_at=NOW()-INTERVAL '1 hour'")
  // AuthService is explicitly stubbed; controller HTTP + business service + database are real.
  for (const stations of [[ids.stations.bdIn, ids.stations.bdOut], [ids.stations.bdIn, ids.stations.laIn]]) {
    await ds.query("UPDATE attendance_event_revisions SET occurred_at=NOW()-INTERVAL '1 hour' WHERE event_id IN (SELECT id FROM attendance_events WHERE employee_id=$1)", [emp.employeeId])
    const code = await fresh(), requests = stations.map(station => ({ station, input: { eventId: randomUUID(), token: code.token } }))
    const responses = await Promise.all(requests.map(r => send(r.station, r.input)))
    assert.deepEqual(responses.map(r => r.status), [200, 200])
    assert.equal(responses.filter(r => r.data.decision === "ALLOW").length, 1)
    assert.deepEqual(await counts(code.tokenId), { redemptions: 1, allowed: 1, events: 1 })
    const winner = responses.findIndex(r => r.data.decision === "ALLOW"), saved = responses[winner].data
    // Advance application clock beyond TTL; no client time is supplied to API.
    const OriginalDate = Date, future = OriginalDate.now() + 61000
    globalThis.Date = class extends OriginalDate { constructor(...args) { super(...(args.length ? args : [future])) } static now() { return future } }
    let replay
    try { replay = await send(requests[winner].station, requests[winner].input) } finally { globalThis.Date = OriginalDate }
    assert.equal(replay.status, 200); assert.equal(replay.data.attendanceEventId, saved.attendanceEventId); assert.equal(replay.data.occurredAt, saved.occurredAt)
    assert.deepEqual(await counts(code.tokenId), { redemptions: 1, allowed: 1, events: 1 })
    const changed = await send(requests[winner].station, { ...requests[winner].input, token: "changed" }); assert.equal(changed.status, 409)
    const denied = await send(requests[winner].station, { eventId: randomUUID(), token: code.token }); assert.equal(denied.data.decision, "DENIED")
    t.diagnostic(JSON.stringify({ scenario: "race-and-retry", stations, tokenId: code.tokenId, results: responses.map(r => ({ status: r.status, decision: r.data.decision, reason: r.data.reasonCode })), counts: await counts(code.tokenId), retryAttendanceId: replay.data.attendanceEventId, clock: "server advanced 61 seconds" }))
  }
  const code = await fresh(), eventId = randomUUID()
  failRecord = true
  const failed = await send(ids.stations.laOut, { eventId, token: code.token }); assert.equal(failed.status, 500)
  assert.deepEqual(await counts(code.tokenId), { redemptions: 0, allowed: 0, events: 0 })
  assert.equal((await ds.query("SELECT COUNT(*)::int AS n FROM access_attempts WHERE event_id=$1", [eventId]))[0].n, 0)
  failRecord = false
  const recovered = await send(ids.stations.laOut, { eventId, token: code.token }); assert.equal(recovered.data.decision, "ALLOW")
  const [snapshot] = await ds.query(`SELECT r.activity_factory_id, a.factory_id FROM attendance_events e JOIN attendance_event_revisions r ON r.event_id=e.id AND r.revision_no=e.current_revision_no JOIN employee_assignments a ON a.id=r.organization_assignment_id WHERE e.id=$1`, [recovered.data.attendanceEventId])
  assert.equal(snapshot.factory_id, ids.factories.la); assert.equal(snapshot.activity_factory_id, snapshot.factory_id)
  t.diagnostic(JSON.stringify({ scenario: "record-failure-rollback-and-retry", tokenId: code.tokenId, rollbackHttp: failed.status, retryDecision: recovered.data.decision, counts: await counts(code.tokenId), snapshot }))
  const auditCode = await fresh(), auditEvent = randomUUID()
  failAudit = true
  const auditFailed = await send(ids.stations.bdOut, { eventId: auditEvent, token: auditCode.token })
  failAudit = false
  assert.equal(auditFailed.status, 500); assert.deepEqual(await counts(auditCode.tokenId), { redemptions: 0, allowed: 0, events: 0 })
  assert.equal((await ds.query("SELECT COUNT(*)::int AS n FROM access_attempts WHERE event_id=$1", [auditEvent]))[0].n, 0)
  const expiredCode = await fresh(), OriginalDate = Date, afterExpiry = Date.parse(expiredCode.expiresAt) + 1
  globalThis.Date = class extends OriginalDate { constructor(...args) { super(...(args.length ? args : [afterExpiry])) } static now() { return afterExpiry } }
  let expired
  try { expired = await send(ids.stations.bdOut, { eventId: randomUUID(), token: expiredCode.token }) } finally { globalThis.Date = OriginalDate }
  assert.equal(expired.data.reasonCode, "QR_EXPIRED"); assert.deepEqual(await counts(expiredCode.tokenId), { redemptions: 0, allowed: 0, events: 0 })
  const grantCode = await fresh()
  await ds.query("UPDATE access_grants SET revoked_at=NOW() WHERE employee_id=$1 AND factory_id=$2", [emp.employeeId, ids.factories.la])
  const noGrant = await send(ids.stations.laIn, { eventId: randomUUID(), token: grantCode.token })
  assert.equal(noGrant.data.reasonCode, "QR_ACCESS_DENIED"); assert.deepEqual(await counts(grantCode.tokenId), { redemptions: 0, allowed: 0, events: 0 })
  await ds.query("UPDATE access_grants SET revoked_at=NULL WHERE employee_id=$1 AND factory_id=$2", [emp.employeeId, ids.factories.la])
  await ds.query("UPDATE employee_assignments SET valid_to=NOW() WHERE employee_id=$1 AND factory_id=$2", [emp.employeeId, ids.factories.la])
  const noAssignment = await send(ids.stations.laIn, { eventId: randomUUID(), token: grantCode.token })
  assert.equal(noAssignment.data.reasonCode, "EMPLOYEE_ASSIGNMENT_REQUIRED"); assert.deepEqual(await counts(grantCode.tokenId), { redemptions: 0, allowed: 0, events: 0 })
  t.diagnostic(JSON.stringify({ scenario: "audit-rollback-expired-first-request-and-missing-policy", auditHttp: auditFailed.status, firstExpired: expired.data.reasonCode, absentGrant: noGrant.data.reasonCode, absentAssignment: noAssignment.data.reasonCode, counts: await counts(grantCode.tokenId) }))
})


