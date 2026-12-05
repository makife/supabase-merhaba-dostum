import { useTheme } from "next-themes"
import { Toaster as Sonner, toast } from "sonner"

type ToasterProps = React.ComponentProps<typeof Sonner>

const Toaster = ({ ...props }: ToasterProps) => {
  const { theme = "system" } = useTheme()

  return (
    <Sonner
      theme={theme as ToasterProps["theme"]}
      className="toaster app-notices group"
      position="bottom-center"
      expand={false}
      richColors
      closeButton
      toastOptions={{
        classNames: {
          toast: "app-notice",
          description: "app-notice-description",
          actionButton: "app-notice-action",
          cancelButton: "app-notice-cancel",
          title: "app-notice-title",
          success: "app-notice-success",
          error: "app-notice-error",
          warning: "app-notice-warning",
          info: "app-notice-info",
        },
      }}
      {...props}
    />
  )
}

export { Toaster, toast }
