import { useId, useState } from "react"
import { IconButton, InputAdornment, TextField, type TextFieldProps } from "@mui/material"
import { Eye, EyeOff } from "lucide-react"

/** A masked-by-default field with an independent, keyboard-accessible visibility control. */
export default function PasswordField({ label = "Mật khẩu", id, slotProps, disabled, ...props }: Omit<TextFieldProps, "type">) {
  const generatedId = useId()
  const fieldId = id || generatedId
  const [visible, setVisible] = useState(false)
  const name = typeof label === "string" ? label.toLocaleLowerCase("vi-VN") : "mật khẩu"
  return <TextField
    {...props}
    id={fieldId}
    label={label}
    disabled={disabled}
    type={visible ? "text" : "password"}
    slotProps={{
      ...slotProps,
      input: ownerState => {
        const input = typeof slotProps?.input === "function" ? slotProps.input(ownerState) : slotProps?.input
        return {
          ...input,
          endAdornment: <>{input?.endAdornment}<InputAdornment position="end">
            <IconButton
              type="button"
              edge="end"
              aria-label={`${visible ? "Ẩn" : "Hiện"} ${name}`}
              aria-controls={fieldId}
              aria-pressed={visible}
              disabled={disabled}
              onMouseDown={event => event.preventDefault()}
              onClick={() => setVisible(value => !value)}
            >
              {visible ? <EyeOff size={20} aria-hidden="true" /> : <Eye size={20} aria-hidden="true" />}
            </IconButton>
          </InputAdornment></>,
        }
      },
    }}
  />
}
