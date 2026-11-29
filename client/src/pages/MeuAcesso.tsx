import { useAccess } from "@/contexts/AccessContext";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  catalogoAcessos,
  labelDoPerfil,
} from "@shared/permissions";

/**
 * Cada e-mail liberado tem uma matriz própria. Esta tela é somente leitura:
 * o root é quem personaliza em `/acessos`, e aqui a pessoa confere o que
 * realmente está vigente para o seu acesso.
 */
export default function MeuAcesso() {
  const { identidade, papel, perfil, perfisDisponiveis, config } = useAccess();

  return (
    <div className="p-6 space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Meu acesso</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-xs text-muted-foreground">
          <p>
            Acesso de <b className="text-foreground">{identidade ?? "—"}</b> · papel{" "}
            <b className="text-foreground">{papel ?? "—"}</b> · perfil ativo{" "}
            <b className="text-foreground">{perfil ? labelDoPerfil(perfil) : "—"}</b>.
          </p>
          <p>
            Esta matriz é particular deste e-mail. O que for alterado aqui não vem
            da configuração global e não altera o acesso de outra pessoa.
          </p>
        </CardContent>
      </Card>

      {perfisDisponiveis.map(perfilDisponivel => (
        <Card key={perfilDisponivel}>
          <CardHeader>
            <CardTitle className="text-sm">
              Perfil {labelDoPerfil(perfilDisponivel)}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Rota</TableHead>
                    <TableHead className="w-[90px]">Ver no menu</TableHead>
                    <TableHead className="w-[90px]">Abrir tela</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {catalogoAcessos().map(({ path, label }) => {
                    const permissao = config.permissoes[perfilDisponivel]?.[path];
                    return (
                      <TableRow key={path}>
                        <TableCell className="text-xs">
                          {label} <span className="font-mono text-[10px] text-muted-foreground">{path}</span>
                        </TableCell>
                        <TableCell className="text-xs">{permissao?.ver ? "Sim" : "Não"}</TableCell>
                        <TableCell className="text-xs">{permissao?.acessar ? "Sim" : "Não"}</TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
