# Publica os commits locais no GitHub sem deixar o PAT salvo no perfil do git.
# Uso: pwsh -File scripts/publicar-github.ps1   (ou execute no PowerShell)

param(
  [string] $Repositorio = "https://github.com/devjambr-hue/https-github.com-seu-usuario-gestao-turno.git",
  [string] $Branch = "main"
)

$ErrorActionPreference = "Stop"
Set-Location (Split-Path -Parent $PSScriptRoot)

$seguro = Read-Host "PAT do GitHub (com permissao de push)" -AsSecureString
$token = [System.Net.NetworkCredential]::new("", $seguro).Password
if ([string]::IsNullOrWhiteSpace($token)) {
  throw "PAT vazio."
}

# -c vale so para este comando: o token nao fica no .git/config, e
# credential.helper= impede que o Windows Credential Manager o guarde.
$urlComToken = $Repositorio.Insert(8, "$token@")
try {
  git -c credential.helper= -c "remote.origin.url=$urlComToken" push -u origin "HEAD:$Branch"
  if ($LASTEXITCODE -ne 0) {
    throw "git push falhou (codigo $LASTEXITCODE). Confira o PAT e a permissao de escrita."
  }
}
finally {
  $token = $null
}

"Push concluido: $Repositorio ($Branch)"
