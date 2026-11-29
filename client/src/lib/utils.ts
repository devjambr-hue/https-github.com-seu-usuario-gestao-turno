import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

// clsx junta as classes condicionais; twMerge remove a versão anterior quando
// uma classe Tailwind conflitante aparece depois (ex.: "px-2" e "px-4").
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
