-- Informe diario del mercado de LALIGA (ver src/server/mercado/informe.ts).
--
-- Una fila por cambio de mercado. Son datos públicos (cotizaciones), no de
-- ningún usuario, pero igualmente solo el servidor (service_role) lee y escribe:
-- RLS activado y sin políticas.
create table if not exists public.fantasy_market_report (
  fecha text primary key,
  datos jsonb not null,
  generado timestamptz not null default now()
);

alter table public.fantasy_market_report enable row level security;

-- Se rehace tras el cambio de valores (~00:15 en Madrid): a las 23:40 UTC y,
-- por si LALIGA tarda o es horario de verano, otra vez a las 05:10 UTC.
-- El secreto se lee de Vault, como el repaso horario de avisos.
select cron.unschedule(jobid) from cron.job where jobname = 'ligalab-informe-mercado';
select cron.schedule(
  'ligalab-informe-mercado',
  '40 23 * * *',
  $$
  select net.http_get(
    url := 'https://fantasy-copilot-sigma.vercel.app/api/cron/mercado',
    headers := jsonb_build_object(
      'Authorization',
      'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret_ligalab')
    ),
    timeout_milliseconds := 60000
  );
  $$
);
select cron.unschedule(jobid) from cron.job where jobname = 'ligalab-informe-mercado-2';
select cron.schedule(
  'ligalab-informe-mercado-2',
  '10 5 * * *',
  $$
  select net.http_get(
    url := 'https://fantasy-copilot-sigma.vercel.app/api/cron/mercado',
    headers := jsonb_build_object(
      'Authorization',
      'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret_ligalab')
    ),
    timeout_milliseconds := 60000
  );
  $$
);
