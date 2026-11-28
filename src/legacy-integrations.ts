function httpsURL(value?: string) {
  if (!value || !URL.canParse(value)) return
  const url = new URL(value)
  if (url.protocol === 'https:' && !url.username && !url.password) return url.href
}

function numericId(value?: string) {
  return value && /^\d{1,20}$/.test(value) ? value : undefined
}

export const marketTickerURL = httpsURL(process.env.ARKUS_MARKET_TICKER_URL)
const mgidSiteId = numericId(process.env.MGID_SITE_ID)
export const mgidScriptURL = mgidSiteId ? `https://jsc.mgid.com/site/${mgidSiteId}.js` : undefined
export const mgidSidebarWidget = numericId(process.env.MGID_SIDEBAR_WIDGET_ID)
