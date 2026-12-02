// Mergen OS - Dinamik arac adlari icin tek kaynak (borc haritasi 3, 2026-10-18).
// Yerel Google araclari "gw_<arac>", MCP baglayici araclari "cx_<baglayici>_<slug>" olarak kaydedilir. Ad uretimi ve
// ters cozumleme yalniz buradan yapilir; once 6 yerde elle yaziliydi (buyuk/kucuk harf uyusmazligi Iris'i araçsiz birakti).
const PREFIX = { workspace: 'gw_', connector: 'cx_' };
const COMPOSIO = 'composio';   // composio.js oturumu bu adla baglanir

// Baglayici arac adi: kucuk harf, yalniz [a-z0-9_]. Kesme 60 (eskiden 20: ayni oneki paylasan araclar birbirini eziyordu).
const toolSlug = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 60);

const workspaceName = tool => PREFIX.workspace + tool;
const connectorPrefix = connector => PREFIX.connector + connector + '_';
const connectorName = (connector, tool) => connectorPrefix(connector) + toolSlug(tool);
// Bir Composio toolkit'inin kayitli arac oneki (ornek: GMAIL -> "cx_composio_gmail_")
const composioPrefix = toolkit => connectorPrefix(COMPOSIO) + String(toolkit).toLowerCase() + '_';
// Composio katalog adindan kayitli arac adi: GMAIL_FETCH_EMAILS -> cx_composio_gmail_fetch_emails. 2026-10-23: composioPrefix(tk) + toolSlug(slug)
// toolkit adini IKI kez yaziyordu (cx_composio_gmail_gmail_...) ve bu adlar hic eslesmiyordu; tek dogru yol budur.
const composioTool = slug => connectorPrefix(COMPOSIO) + toolSlug(slug);
const isDynamic = name => String(name).startsWith(PREFIX.workspace) || String(name).startsWith(PREFIX.connector);

// Ters cozumleme: { provider: 'workspace'|'composio'|'connector', connector?, tool } ya da null.
// Composio icin tool, katalog adinin buyuk harf bicimidir (integrations.classifyComposio bunu bekler).
function parse(name) {
  const n = String(name || '');
  if (n.startsWith(PREFIX.workspace)) return { provider: 'workspace', tool: n.slice(PREFIX.workspace.length) };
  if (n.startsWith(connectorPrefix(COMPOSIO))) return { provider: 'composio', connector: COMPOSIO, tool: n.slice(connectorPrefix(COMPOSIO).length).toUpperCase() };
  if (n.startsWith(PREFIX.connector)) { const rest = n.slice(PREFIX.connector.length); const i = rest.indexOf('_'); return i > 0 ? { provider: 'connector', connector: rest.slice(0, i), tool: rest.slice(i + 1) } : null; }
  return null;
}

module.exports = { PREFIX, COMPOSIO, toolSlug, workspaceName, connectorPrefix, connectorName, composioPrefix, composioTool, isDynamic, parse };
