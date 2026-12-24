/**
 * The shape the API fills in, drawn before it answers.
 *
 * Each placeholder copies the box of the real thing: same card padding, same media
 * ratio, same button height, and the text lines are drawn inside the real text
 * elements so they take that element's line height in either language. The grid
 * therefore keeps its height and nothing moves when the data lands.
 */
export function ProductCardSkeleton() {
  return (
    <article className="product-card product-card-skeleton" aria-hidden="true">
      <div className="product-card-media skeleton skeleton-media" />
      <div className="product-card-body">
        <span className="eyebrow">
          <span className="skeleton skeleton-text skeleton-w-60" />
        </span>
        <h3>
          <span className="skeleton skeleton-text skeleton-w-80" />
        </h3>
        <div className="product-card-meta">
          <span className="skeleton skeleton-text skeleton-w-40" />
        </div>
        <span className="skeleton skeleton-button" />
      </div>
    </article>
  );
}

export default ProductCardSkeleton;
