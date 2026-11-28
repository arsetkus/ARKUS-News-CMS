export const editorialPageSlug = 'newsroom'
export const termsPageSlug = 'terms-conditions'

export function pagePath(slug: string) {
  if (slug === editorialPageSlug) return '/contact'
  if (slug === termsPageSlug) return '/terms-conditions'
  return `/pages/${slug}`
}
