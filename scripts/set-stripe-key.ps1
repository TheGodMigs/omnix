# Saves a Stripe TEST secret key to .env.local for local development, without showing it.
# Usage:  powershell -ExecutionPolicy Bypass -File scripts\set-stripe-key.ps1
# Get the key from the Stripe dashboard (sandbox): Developers > API keys > Secret key.
# The key never leaves this machine; .env.local is git-ignored.
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)

$secure = Read-Host 'Paste your Stripe test secret key (sk_test_...), then press Enter' -AsSecureString
$key = [System.Net.NetworkCredential]::new('', $secure).Password.Trim()

if ($key -notmatch '^(sk|rk)_test_[A-Za-z0-9]+$') {
  Write-Host 'That is not a Stripe TEST key (it should start with sk_test_). Nothing was saved.' -ForegroundColor Red
  exit 1
}

$path = '.env.local'
$lines = @()
if (Test-Path $path) { $lines = @(Get-Content $path | Where-Object { $_ -notmatch '^#? ?STRIPE_SECRET_KEY' }) }
$lines += "STRIPE_SECRET_KEY=$key"
Set-Content -Path $path -Value $lines -Encoding utf8
Write-Host 'Saved the Stripe test key to .env.local.' -ForegroundColor Green
