export const platformSmokeCases = Object.freeze([
  {
    id: "home",
    path: "/",
    expect: {
      status: 200,
      contentTypeIncludes: "text/html",
    },
  },
  {
    id: "posts-index",
    path: "/posts",
    expect: {
      status: 200,
      contentTypeIncludes: "text/html",
    },
  },
  {
    id: "products-index",
    path: "/products",
    expect: {
      status: 200,
      contentTypeIncludes: "text/html",
    },
  },
  {
    id: "published-post",
    path: "/posts/emdash-1-tu-content-model-den-website-van-hanh",
    fixture: {
      type: "content",
      collection: "posts",
      slug: "emdash-1-tu-content-model-den-website-van-hanh",
      status: "published",
    },
    expect: {
      status: 200,
      contentTypeIncludes: "text/html",
      bodyIncludes: ["EmDash 1.0: từ Content Model đến website vận hành"],
    },
  },
  {
    id: "draft-post-hidden",
    path: "/posts/astro-va-emdash-ranh-gioi-giua-du-lieu-va-presentation",
    fixture: {
      type: "content",
      collection: "posts",
      slug: "astro-va-emdash-ranh-gioi-giua-du-lieu-va-presentation",
      status: "draft",
    },
    expect: {
      status: 404,
      bodyExcludes: ["Astro và EmDash: ranh giới giữa dữ liệu và presentation"],
    },
  },
  {
    id: "published-default-page",
    path: "/pages/gioi-thieu-platform",
    fixture: {
      type: "content",
      collection: "pages",
      slug: "gioi-thieu-platform",
      status: "published",
    },
    expect: {
      status: 200,
      contentTypeIncludes: "text/html",
      bodyIncludes: ["Giới thiệu IntelCloud EmDash Platform"],
    },
  },
  {
    id: "published-landing-page",
    path: "/pages/emdash-cms-cho-website-hien-dai",
    fixture: {
      type: "content",
      collection: "pages",
      slug: "emdash-cms-cho-website-hien-dai",
      status: "published",
    },
    expect: {
      status: 200,
      contentTypeIncludes: "text/html",
      bodyIncludes: ["EmDash CMS dành cho website hiện đại"],
    },
  },
  {
    id: "published-product",
    path: "/products/website-doanh-nghiep-emdash-astro",
    fixture: {
      type: "content",
      collection: "products",
      slug: "website-doanh-nghiep-emdash-astro",
      status: "published",
    },
    expect: {
      status: 200,
      contentTypeIncludes: "text/html",
      bodyIncludes: ["Website doanh nghiệp với EmDash"],
    },
  },
  {
    id: "category-archive",
    path: "/category/nen-tang-kien-truc",
    fixture: {
      type: "taxonomy",
      taxonomy: "category",
      slug: "nen-tang-kien-truc",
    },
    expect: {
      status: 200,
      contentTypeIncludes: "text/html",
    },
  },
  {
    id: "type-archive",
    path: "/type/website-nen-tang-web",
    fixture: {
      type: "taxonomy",
      taxonomy: "type",
      slug: "website-nen-tang-web",
    },
    expect: {
      status: 200,
      contentTypeIncludes: "text/html",
    },
  },
  {
    id: "tag-archive",
    path: "/tag/emdash-cms",
    fixture: {
      type: "taxonomy",
      taxonomy: "tag",
      slug: "emdash-cms",
    },
    expect: {
      status: 200,
      contentTypeIncludes: "text/html",
    },
  },
  {
    id: "missing-post-stays-404",
    path: "/posts/__intelcloud_smoke_missing__",
    expect: {
      status: 404,
    },
  },
  {
    id: "missing-taxonomy-stays-404",
    path: "/category/__intelcloud_smoke_missing__",
    expect: {
      status: 404,
    },
  },
  {
    id: "search-published-content",
    path: "/search?q=EmDash",
    expect: {
      status: 200,
      contentTypeIncludes: "text/html",
      bodyIncludes: ["/posts/emdash-1-tu-content-model-den-website-van-hanh"],
      bodyExcludes: [
        "/posts/astro-va-emdash-ranh-gioi-giua-du-lieu-va-presentation",
      ],
    },
  },
  {
    id: "rss-published-only",
    path: "/rss.xml",
    expect: {
      status: 200,
      contentTypeIncludes: "application/rss+xml",
      bodyIncludes: [
        "<rss",
        "/posts/emdash-1-tu-content-model-den-website-van-hanh",
      ],
      bodyExcludes: [
        "/posts/astro-va-emdash-ranh-gioi-giua-du-lieu-va-presentation",
      ],
    },
  },
]);
