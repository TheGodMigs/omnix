# Saves an Anthropic API key to .env.local for local development, without showing it.
# Usage:  powershell -ExecutionPolicy Bypass -File scripts\set-anthropic-key.ps1
# Create the key at platform.claude.com > API keys (a workspace with a monthly spend limit
# is recommended). The key never leaves this machine; .env.local is git-ignored.
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)

$secure = Read-Host 'Paste your Anthropic API key (sk-ant-...), then press Enter' -AsSecureString
$key = [System.Net.NetworkCredential]::new('', $secure).Password.Trim()

if ($key -notmatch '^sk-ant-[A-Za-z0-9_-]+$') {
  Write-Host 'That is not an Anthropic API key (it should start with sk-ant-). Nothing was saved.' -ForegroundColor Red
  exit 1
}

$path = '.env.local'
$lines = @()
if (Test-Path $path) { $lines = @(Get-Content $path | Where-Object { $_ -notmatch '^#? ?ANTHROPIC_API_KEY' }) }
$lines += "ANTHROPIC_API_KEY=$key"
Set-Content -Path $path -Value $lines -Encoding utf8
Write-Host 'Saved the Anthropic API key to .env.local.' -ForegroundColor Green
