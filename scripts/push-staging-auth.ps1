# Applies the [remotes.staging] auth settings in supabase/config.jsonc to the linked
# hosted project. Supabase requires the SMTP password with every auth change, so this
# asks for the Resend API key (hidden), uses it for this push only, then clears it.
# The key is never written to disk.
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)

$secure = Read-Host 'Resend API key (hidden)' -AsSecureString
$bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
try {
  $env:RESEND_API_KEY = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr)
  # Shows the exact changes and asks before writing anything.
  pnpm.cmd exec supabase config push
} finally {
  Remove-Item Env:RESEND_API_KEY -ErrorAction SilentlyContinue
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
}
