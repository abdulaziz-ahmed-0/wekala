/**
 * The shape the API fills in, drawn before it answers.
 *
 * Each placeholder copies the box of the real thing: same card padding, same media
 * ratio, same button height, and the text lines are drawn inside the real text
 * elements so they take that element's line height in either language. The grid
 * therefore keeps its height and nothing moves when the data lands.
 */

/** One bar standing in for a line of text, drawn inside a real text element. */
export function SkeletonLine({ width = 'skeleton-w-80', className = '' }) {
  return <span className={`skeleton skeleton-text ${width}${className ? ` ${className}` : ''}`} />;
}

export function ProductCardSkeleton({ twoLineEyebrow = true }) {
  return (
    <article
      className={`product-card product-card-skeleton${twoLineEyebrow ? '' : ' is-one-line-eyebrow'}`}
      aria-hidden="true"
    >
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

/**
 * A product grid, in the same grid the products land in, so the columns and the row
 * height are already right: the cards are the same box before and after.
 */
export function ProductGridSkeleton({ count = 8, className = 'product-grid', twoLineEyebrow = true }) {
  return (
    <div className={className} aria-busy="true">
      {Array.from({ length: count }, (_, index) => (
        <ProductCardSkeleton key={index} twoLineEyebrow={twoLineEyebrow} />
      ))}
    </div>
  );
}

/**
 * The product page: the gallery keeps its exact box (4 / 5, the same border), and the
 * column beside it draws the lines the product will fill, so the fold does not move.
 */
export function ProductDetailSkeleton() {
  return (
    <div className="container page" aria-busy="true">
      <div className="product-detail">
        <div className="gallery">
          <div className="gallery-main">
            <div className="skeleton skeleton-media" />
          </div>
          <div className="gallery-thumbs" aria-hidden="true">
            {[0, 1, 2, 3].map((index) => (
              <span className="skeleton skeleton-thumb" key={index} />
            ))}
          </div>
        </div>

        <div className="product-info">
          <span className="eyebrow">
            <SkeletonLine width="skeleton-ch-18" />
          </span>
          <h1>
            <SkeletonLine width="skeleton-w-80" />
            <SkeletonLine width="skeleton-w-60" />
          </h1>
          <div className="product-info-stars">
            <span className="skeleton skeleton-text skeleton-ch-10" />
            <span className="skeleton skeleton-text skeleton-ch-6" />
          </div>
          <div className="product-price">
            <SkeletonLine width="skeleton-ch-8" />
          </div>
          <p className="product-desc">
            <SkeletonLine width="skeleton-w-100" />
            <SkeletonLine width="skeleton-w-100" />
            <SkeletonLine width="skeleton-w-60" />
          </p>
          <div className="product-buy">
            <span className="skeleton skeleton-buy-qty" />
            <span className="skeleton skeleton-buy-btn" />
          </div>
          <div className="product-notes">
            <span><SkeletonLine width="skeleton-w-60" /></span>
            <span><SkeletonLine width="skeleton-w-80" /></span>
            <span><SkeletonLine width="skeleton-w-40" /></span>
          </div>
          <div className="detail-block">
            <h2><SkeletonLine width="skeleton-w-40" /></h2>
            <ul className="detail-list">
              <li><SkeletonLine width="skeleton-w-80" /></li>
              <li><SkeletonLine width="skeleton-w-60" /></li>
              <li><SkeletonLine width="skeleton-w-40" /></li>
            </ul>
          </div>
        </div>
      </div>

      <section className="reviews" aria-hidden="true">
        <div className="section-head">
          <div className="skeleton-block">
            <span className="eyebrow"><SkeletonLine width="skeleton-ch-10" /></span>
            <h2><SkeletonLine width="skeleton-w-60" /></h2>
          </div>
        </div>
        {[0, 1].map((index) => (
          <div className="review" key={index}>
            <div className="review-head">
              <div className="skeleton-block"><SkeletonLine width="skeleton-w-40" /></div>
              <span><SkeletonLine width="skeleton-ch-8" /></span>
            </div>
            <p>
              <SkeletonLine width="skeleton-w-100" />
              <SkeletonLine width="skeleton-w-80" />
            </p>
          </div>
        ))}
      </section>
    </div>
  );
}

/** The order list on the account page: one row per order, in the same rows. */
export function OrderRowsSkeleton({ count = 3 }) {
  return (
    <div className="order-list" aria-busy="true">
      {Array.from({ length: count }, (_, index) => (
        <div className="order-row" key={index}>
          <div>
            <h3><SkeletonLine width="skeleton-ch-10" /></h3>
            <span className="muted small"><SkeletonLine width="skeleton-ch-14" /></span>
          </div>
          <span className="skeleton skeleton-badge" />
          <strong><SkeletonLine width="skeleton-ch-6" /></strong>
          <span className="skeleton skeleton-button-sm" />
        </div>
      ))}
    </div>
  );
}

/** One order: the head, the lines and the summary, in the page's own boxes. */
export function OrderPageSkeleton() {
  return (
    <div className="container page" aria-busy="true">
      <div className="order-head">
        <span className="eyebrow"><SkeletonLine width="skeleton-ch-14" /></span>
        <h1><SkeletonLine width="skeleton-w-60" /></h1>
        <div className="order-meta">
          {[0, 1, 2, 3].map((index) => (
            <span key={index}><SkeletonLine width="skeleton-ch-10" /></span>
          ))}
        </div>
      </div>

      <div className="cart-layout">
        <div>
          <div className="panel">
            <h2><SkeletonLine width="skeleton-w-40" /></h2>
            <div className="cart-lines">
              {[0, 1].map((index) => (
                <div className="cart-line" key={index}>
                  <span className="skeleton skeleton-cart-thumb" />
                  <div>
                    <h3><SkeletonLine width="skeleton-w-60" /></h3>
                    <span className="muted"><SkeletonLine width="skeleton-ch-10" /></span>
                  </div>
                  <div className="cart-line-total"><SkeletonLine width="skeleton-ch-6" /></div>
                </div>
              ))}
            </div>
          </div>
        </div>
        <aside className="summary">
          <h2><SkeletonLine width="skeleton-w-60" /></h2>
          {[0, 1, 2].map((index) => (
            <div className="summary-row" key={index}>
              <span><SkeletonLine width="skeleton-ch-6" /></span>
              <span><SkeletonLine width="skeleton-ch-6" /></span>
            </div>
          ))}
        </aside>
      </div>
    </div>
  );
}

export default ProductCardSkeleton;
