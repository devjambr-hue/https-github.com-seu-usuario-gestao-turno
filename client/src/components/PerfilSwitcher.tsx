import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAccess } from "@/contexts/AccessContext";
import { labelDoPerfil, type Perfil } from "@shared/permissions";

/**
 * Seletor de perfil ativo, usado nas DUAS barras (barra superior e rodapé
 * lateral) — mesma lista, mesmos rótulos, vinda do `AccessContext`.
 *
 * Mostra só o que o papel pode assumir: root escolhe entre os três, gestor
 * entre gestor e operador, operador fica no seu (aí o seletor some, sem
 * item único ocupando espaço). É o que permite testar a matriz sem trocar
 * de e-mail.
 */
export default function PerfilSwitcher({
  className,
  size = "sm",
}: {
  className?: string;
  size?: "sm" | "default";
}) {
  const { perfisDisponiveis, perfil, trocarPerfil } = useAccess();

  if (perfisDisponiveis.length <= 1) return null;

  return (
    <Select
      value={perfil ?? undefined}
      onValueChange={valor => trocarPerfil(valor as Perfil)}
    >
      <SelectTrigger
        size={size}
        className={className}
        aria-label="Trocar perfil de acesso"
        title="Perfil de acesso ativo"
      >
        <SelectValue placeholder="Perfil" />
      </SelectTrigger>
      <SelectContent>
        {perfisDisponiveis.map(item => (
          <SelectItem key={item} value={item}>
            {labelDoPerfil(item)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
