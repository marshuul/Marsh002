import { Ring } from "ldrs/react";
import "ldrs/react/Ring.css";

interface SpinnerProps {
  size?: string | number;
  stroke?: string | number;
  bgOpacity?: string | number;
  speed?: string | number;
  color?: string;
}

export default function Spinner({
  size = 23,
  stroke = 3,
  bgOpacity = 0,
  speed = 1.4,
  color = "var(--color)",
}: SpinnerProps) {
  return <Ring size={size} stroke={stroke} bgOpacity={bgOpacity} speed={speed} color={color} />;
}
