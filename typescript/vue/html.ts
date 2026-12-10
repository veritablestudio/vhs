// Puts a rendered page into index.html: its markup and its chunk links.

const APP_DIV = /(<div id="app"[^>]*>)\s*(<\/div>)/;

// The template with the app in its <div id="app">, which must exist.
type InjectAppInput = {
  template: string;
  appHtml: string;
};
function injectApp(input: InjectAppInput): string {
  if (!APP_DIV.test(input.template)) {
    throw new Error('index.html needs an empty <div id="app"></div>.');
  }
  return input.template.replace(APP_DIV, (_match, open, close): string => {
    return `${open}${input.appHtml}${close}`;
  });
}

// Vite's SSR manifest: for each module, the built files it needs.
type SsrManifest = Record<string, ReadonlyArray<string>>;

// Links for the files a page's modules need, minus ones the template has.
type PreloadLinksInput = {
  modules: ReadonlyArray<string>;
  manifest: SsrManifest;
  template: string;
};
function preloadLinks(input: PreloadLinksInput): string {
  const files = new Set<string>();
  for (const module of input.modules) {
    const needed = input.manifest[module];
    if (needed === undefined) {
      continue;
    }
    for (const file of needed) {
      files.add(file);
    }
  }

  const links: Array<string> = [];
  for (const file of files) {
    if (input.template.includes(file)) {
      continue;
    }
    if (file.endsWith(".js")) {
      links.push(`<link rel="modulepreload" crossorigin href="${file}">`);
      continue;
    }
    if (file.endsWith(".css")) {
      links.push(`<link rel="stylesheet" href="${file}">`);
    }
  }
  return links.join("");
}

// The HTML with extra tags just before </head>.
type InjectHeadInput = {
  html: string;
  tags: string;
};
function injectHead(input: InjectHeadInput): string {
  if (input.tags.length === 0) {
    return input.html;
  }
  return input.html.replace("</head>", `${input.tags}</head>`);
}

// Tags at the end of <body>, like the answers a page was built with.
type InjectBodyInput = {
  html: string;
  tags: string;
};
function injectBody(input: InjectBodyInput): string {
  if (input.tags.length === 0) {
    return input.html;
  }
  return input.html.replace("</body>", `${input.tags}</body>`);
}

export { injectApp, injectBody, injectHead, preloadLinks, type SsrManifest };
