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

/* -------------------------------------------------------------- admin
   The admin screens answer one question at a time: the stats, a table, one form.
   Their labels and table heads are static copy, so those stay on the page from the
   first paint and only the values are drawn as placeholders. The columns therefore
   keep the width their own headings give them, and the panel keeps its height.
   ------------------------------------------------------------------------ */

/** One placeholder row: a line in every cell, sized like the value that lands there. */
export function TableRowsSkeleton({ rows = 5, cells = ['skeleton-w-60', 'skeleton-ch-10', 'skeleton-ch-8'] }) {
  return Array.from({ length: rows }, (_, row) => (
    <tr key={row} aria-hidden="true">
      {cells.map((width, cell) => (
        <td key={cell}>
          <SkeletonLine width={width} />
        </td>
      ))}
    </tr>
  ));
}

/** The four numbers at the top of the dashboard, in their own cards. */
export function StatGridSkeleton({ count = 4 }) {
  return (
    <div className="stat-grid" aria-busy="true">
      {Array.from({ length: count }, (_, index) => (
        <div className="stat" key={index}>
          <span>
            <SkeletonLine width="skeleton-ch-8" />
          </span>
          <strong>
            <SkeletonLine width="skeleton-ch-6" />
          </strong>
        </div>
      ))}
    </div>
  );
}

/** Rows of the products table: the photo and the two lines of the name cell, the
    numbers, and the two buttons at the end of the row. */
export function ProductRowsSkeleton({ rows = 8 }) {
  return Array.from({ length: rows }, (_, row) => (
    <tr key={row} aria-hidden="true">
      <td>
        <div className="table-product">
          <span className="skeleton skeleton-table-thumb" />
          <div>
            <SkeletonLine width="skeleton-ch-14" />
            <span className="muted small">
              <SkeletonLine width="skeleton-ch-10" />
            </span>
          </div>
        </div>
      </td>
      <td><SkeletonLine width="skeleton-ch-6" /></td>
      <td><SkeletonLine width="skeleton-ch-6" /></td>
      <td><SkeletonLine width="skeleton-ch-6" /></td>
      <td><SkeletonLine width="skeleton-ch-3" /></td>
      <td><SkeletonLine width="skeleton-ch-3" /></td>
      <td>
        <div className="table-actions">
          <span className="skeleton skeleton-button-xs" />
          <span className="skeleton skeleton-button-xs" />
        </div>
      </td>
    </tr>
  ));
}

/** Rows of the orders table: the order number, the customer and the address under
    it, the date, the counts, the total, the status badge and the status picker. */
export function AdminOrderRowsSkeleton({ rows = 4 }) {
  return Array.from({ length: rows }, (_, row) => (
    <tr key={row} aria-hidden="true">
      <td><SkeletonLine width="skeleton-ch-10" /></td>
      <td>
        <div>
          <SkeletonLine width="skeleton-ch-10" />
        </div>
        <span className="muted small">
          <SkeletonLine width="skeleton-ch-14" />
        </span>
      </td>
      <td><SkeletonLine width="skeleton-ch-8" /></td>
      <td><SkeletonLine width="skeleton-ch-3" /></td>
      <td><SkeletonLine width="skeleton-ch-6" /></td>
      <td><span className="skeleton skeleton-badge" /></td>
      <td><span className="skeleton skeleton-select" /></td>
    </tr>
  ));
}

/** The photo strip of the product form: tiles the size of a real photo, so the row
    is already the right height when the product's own photos land. */
export function PhotoGridSkeleton({ count = 2 }) {
  return (
    <div className="photo-grid" aria-busy="true">
      {Array.from({ length: count }, (_, index) => (
        <span className="photo-item photo-item-skeleton" key={index}>
          <span className="skeleton skeleton-photo" />
        </span>
      ))}
    </div>
  );
}

/** The admin lists on a phone are cards, not tables, so their placeholders are cards
    too: the same thumb, the same two lines of name, four facts and two buttons. */
export function AdminCardsSkeleton({ count = 4 }) {
  return (
    <div className="admin-cards" aria-busy="true">
      {Array.from({ length: count }, (_, index) => (
        <div className="admin-card" key={index} aria-hidden="true">
          <div className="admin-card-head">
            <span className="skeleton skeleton-card-thumb" />
            <div className="admin-card-title">
              <SkeletonLine width="skeleton-w-80" />
              <span className="muted small">
                <SkeletonLine width="skeleton-ch-10" />
              </span>
            </div>
          </div>
          <div className="admin-card-facts">
            {[0, 1, 2, 3].map((cell) => (
              <div key={cell}>
                <span className="admin-card-label">
                  <SkeletonLine width="skeleton-ch-6" />
                </span>
                <SkeletonLine width="skeleton-ch-8" />
              </div>
            ))}
          </div>
          <div className="admin-card-actions">
            <span className="skeleton skeleton-card-button" />
            <span className="skeleton skeleton-card-button" />
          </div>
        </div>
      ))}
    </div>
  );
}

export default ProductCardSkeleton;
