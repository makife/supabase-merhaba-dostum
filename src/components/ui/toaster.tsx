import { useToast } from "@/hooks/use-toast"
import { Check, Info, AlertTriangle } from "lucide-react"
import {
  Toast,
  ToastClose,
  ToastDescription,
  ToastProvider,
  ToastTitle,
  ToastViewport,
} from "@/components/ui/toast"

export function Toaster() {
  const { toasts } = useToast()

  return (
    <ToastProvider>
      {toasts.map(function ({ id, title, description, action, ...props }) {
        return (
          <Toast key={id} {...props}>
            <span className="app-notice-icon" aria-hidden="true">
              {props.variant === "success" ? <Check /> : props.variant === "destructive" ? <AlertTriangle /> : <Info />}
            </span>
            <div className="app-notice-content grid gap-1">
              {title && <ToastTitle>{title}</ToastTitle>}
              {description && (
                <ToastDescription>{description}</ToastDescription>
              )}
            </div>
            {action}
            <ToastClose />
          </Toast>
        )
      })}
      <ToastViewport data-radix-toast-viewport="" />
    </ToastProvider>
  )
}
