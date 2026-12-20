import { captureAttribution, withAttribution } from './attribution'
import { SITE_CONFIG, TRACKING_EVENTS } from './config'
import { initializeTracking, trackEvent } from './tracking'

const articleSlug = document.body.dataset.articleSlug || 'articles-index'
const articleCategories: Record<string, string> = {
  'articles-index': 'articles_index',
  '10x10-bedroom-layout': 'measured_layouts',
  '8x10-bedroom-full-bed-desk': 'measured_layouts',
  '9x10-bedroom-queen-bed': 'measured_layouts',
  'small-bedroom-desk-dresser': 'measured_layouts',
  'bedroom-layout-clearance-guide': 'measurement_planning',
  'bedside-storage-under-12-inches': 'storage_furniture',
  'desks-under-36-inches': 'storage_furniture',
  'narrow-dressers-under-24-inches': 'storage_furniture',
  'storage-bed-drawers-vs-lift-up': 'storage_furniture',
  'dorm-room-shopping-plan-under-300': 'dorm_budget',
}
const articleCategory = articleCategories[articleSlug] || 'room_guides'
const shopFrom = new URLSearchParams(window.location.search).get('shop_from')
const upstreamLocation = shopFrom === 'result_buying_guide' || shopFrom === 'clearance_furniture' || shopFrom === 'clearance_hero'
  ? shopFrom
  : undefined

captureAttribution()
initializeTracking({
  page_type: articleSlug === 'articles-index' ? 'articles_index' : 'article',
  article_slug: articleSlug,
  article_category: articleCategory,
  content_group: articleCategory,
  ...(upstreamLocation ? { upstream_location: upstreamLocation } : {}),
})

// Preserve the original Pinterest campaign through the article → Gumroad hop.
// The article's fallback UTM remains useful for direct/SEO visits, while an
// existing campaign takes precedence so a future purchase can be tied to the pin.
document.querySelectorAll<HTMLAnchorElement>('[data-destination="gumroad"]').forEach((link) => {
  link.href = withAttribution(link.href)
})

document.querySelectorAll<HTMLAnchorElement>('[data-track-link]').forEach((link) => {
  link.addEventListener('click', () => {
    const productCard = link.closest<HTMLElement>('.product-card')
    const productCards = productCard ? Array.from(productCard.parentElement?.querySelectorAll('.product-card') ?? []) : []
    const productPosition = productCard ? productCards.indexOf(productCard) + 1 : 0
    const eventName = link.dataset.event || 'article_link_click'
    const amazonClick = eventName === TRACKING_EVENTS.affiliateProductClicked
    const gumroadClick = eventName === TRACKING_EVENTS.productCtaClicked
    const productName = link.dataset.productName || productCard?.querySelector('h3')?.textContent?.trim()
    trackEvent(eventName, {
      article_slug: articleSlug,
      location: link.dataset.location || 'article',
      click_target: link.dataset.trackLink || 'link',
      destination: link.dataset.destination || new URL(link.href, window.location.href).hostname,
      ...(link.dataset.articleTarget ? { article_target: link.dataset.articleTarget, link_url: link.href } : {}),
      ...(upstreamLocation && (amazonClick || gumroadClick) ? { upstream_location: upstreamLocation } : {}),
      ...(link.dataset.productId ? { product_id: link.dataset.productId } : {}),
      ...(link.dataset.productCategory ? { product_category: link.dataset.productCategory } : {}),
      ...(link.dataset.searchTerm ? { search_term: link.dataset.searchTerm } : {}),
      ...(link.dataset.asin ? { product_asin: link.dataset.asin } : {}),
      ...(productPosition ? { product_position: productPosition } : {}),
      ...(link.dataset.asin ? { link_type: 'product_detail' } : link.dataset.amazonSearch ? { link_type: 'amazon_search' } : {}),
      click_text: link.textContent?.trim().slice(0, 100) || 'unlabeled_link',
      ...(productName ? { product_name: productName } : {}),
    }, { pinterest: amazonClick })
  })
})

const sections = document.querySelectorAll<HTMLElement>('[data-article-section]')
if (sections.length && 'IntersectionObserver' in window) {
  const sectionsSeen = new Set<string>()
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return
      const section = (entry.target as HTMLElement).dataset.articleSection
      if (!section || sectionsSeen.has(section)) return
      sectionsSeen.add(section)
      trackEvent(TRACKING_EVENTS.sectionViewed, {
        page_type: 'article',
        article_slug: articleSlug,
        section,
      }, { pinterest: false })
      observer.unobserve(entry.target)
    })
  }, { threshold: 0.35 })
  sections.forEach((section) => observer.observe(section))
}

document.querySelectorAll<HTMLAnchorElement>('[data-amazon-search]').forEach((link) => {
  const url = new URL('https://www.amazon.com/s')
  const searchTerm = link.dataset.amazonSearch || ''
  url.searchParams.set('k', searchTerm)
  url.searchParams.set('tag', SITE_CONFIG.amazonAssociateTag)
  link.href = url.toString()
  link.dataset.searchTerm = searchTerm
})

document.querySelectorAll<HTMLButtonElement>('[data-print-guide]').forEach((button) => {
  button.addEventListener('click', () => {
    trackEvent('article_print_requested', {
      article_slug: articleSlug,
      location: button.dataset.location || 'article',
    }, { pinterest: false })
    window.print()
  })
})
