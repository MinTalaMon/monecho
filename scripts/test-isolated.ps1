param(
  [ValidateSet("full","measure","matrix","db","recovery")][string]$Mode="full",
  [string]$Bin="C:\Program Files\PostgreSQL\18\bin"
)
$ErrorActionPreference = 'Stop'
$base = (Resolve-Path ([System.IO.Path]::GetTempPath())).Path
$root = Join-Path $base ('monecho-test-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $root | Out-Null
$pg = Join-Path $root 'data'
$pw = Join-Path $root 'init-password'
$env:PGPASSWORD = [guid]::NewGuid().ToString('N')
$socket = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, 0)
$socket.Start()
$port = $socket.LocalEndpoint.Port
$socket.Stop()
$started = $false
try {
  [IO.File]::WriteAllText($pw,$env:PGPASSWORD)
  & "$bin\initdb.exe" -D $pg -U monecho_test -A scram-sha-256 "--pwfile=$pw" --encoding=UTF8 --locale=C | Out-Null
  if ($LASTEXITCODE -ne 0) { throw 'Test init failed.' }
  Remove-Item -LiteralPath $pw
  & "$bin\pg_ctl.exe" -D $pg -l (Join-Path $root 'postgres.log') -o "-h 127.0.0.1 -p $port" -w start
  if ($LASTEXITCODE -ne 0) { throw 'Test startup failed.' }
  $started = $true
  & "$bin\createdb.exe" -h 127.0.0.1 -p $port -U monecho_test monecho_test
  if ($LASTEXITCODE -ne 0) { throw 'Test DB failed.' }
  $env:TEST_DATABASE_URL = 'postgresql://monecho_test:' + $env:PGPASSWORD + '@127.0.0.1:' + $port + '/monecho_test'
  $env:PLAYWRIGHT_CHANNEL = 'msedge'
  $env:DATABASE_URL=$env:TEST_DATABASE_URL
  function Initialize-RuntimeRole {
    $env:MONECHO_RUNTIME_PASSWORD = [guid]::NewGuid().ToString('N')
    node tests/runtime-role.mjs
    if ($LASTEXITCODE -ne 0) { throw 'Runtime role verification failed.' }
  }
  if ($Mode -in @('measure','matrix','recovery')) {
    npm run db:migrate
    if ($LASTEXITCODE -ne 0) { throw 'Test migration failed.' }
    Initialize-RuntimeRole
    if ($Mode -eq 'measure') { npm exec --yes --package=lighthouse@13.8.0 -- node tests/lab.mjs measure }
    if ($Mode -eq 'matrix') { node tests/lab.mjs matrix }
    if ($Mode -eq 'recovery') { node tests/lab.mjs recovery }
    if ($LASTEXITCODE -ne 0) { throw 'Lab failed.' }
  } else {
    npm run test:db -- --reporter=verbose
    if ($LASTEXITCODE -ne 0) { throw 'Database tests failed.' }
    if ($Mode -eq 'full') {
      Initialize-RuntimeRole
      npm run test:e2e
      if ($LASTEXITCODE -ne 0) { throw 'Browser tests failed.' }
    }
  }
  if ($Mode -in @('full','recovery')) {
    $connect = @('-h','127.0.0.1','-p',$port,'-U','monecho_test')
    $archive = Join-Path $root 'lab.dump'
    & "$bin\pg_dump.exe" @connect -Fc -f $archive monecho_test
    if ($LASTEXITCODE -ne 0) { throw 'Test backup failed.' }
    & "$bin\pg_restore.exe" --list $archive | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'Archive unreadable.' }
    & "$bin\createdb.exe" @connect monecho_restore
    if ($LASTEXITCODE -ne 0) { throw 'New recovery database required.' }
    & "$bin\pg_restore.exe" @connect --no-owner --no-privileges --exit-on-error --single-transaction -d monecho_restore $archive
    if ($LASTEXITCODE -ne 0) { throw 'Recovery failed.' }
    node tests/recovery.mjs
    if ($LASTEXITCODE -ne 0) { throw 'Verification failed.' }
    & "$bin\createdb.exe" @connect monecho_upgrade
    if ($LASTEXITCODE -ne 0) { throw 'New upgrade database required.' }
    node tests/upgrade.mjs
    if ($LASTEXITCODE -ne 0) { throw 'Upgrade failed.' }
  }
} finally {
  if ($started) {
    & "$bin\pg_ctl.exe" -D $pg -m fast -w stop
    if ($LASTEXITCODE -ne 0) { throw 'Test shutdown failed.' }
  }
  $resolved = (Resolve-Path -LiteralPath $root).Path
  if ((Split-Path -Parent $resolved).TrimEnd('\') -eq $base.TrimEnd('\') -and (Split-Path -Leaf $resolved) -match '^monecho-test-[a-f0-9]{32}$') {
    Remove-Item -LiteralPath $resolved -Recurse -Force
  }
}
