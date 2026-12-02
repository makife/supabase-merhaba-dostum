import { RadioReceiver } from "lucide-react";
import { Button } from "@/components/ui/button";

interface HomeRadioButtonProps {
  onClick: () => void;
}

export function HomeRadioButton({ onClick }: HomeRadioButtonProps) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      className="home-radio-button"
      aria-label="Radyoyu aç"
      title="Radyo"
      onClick={onClick}
    >
      <RadioReceiver aria-hidden="true" strokeWidth={2.3} />
    </Button>
  );
}