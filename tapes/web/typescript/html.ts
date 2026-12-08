// Turning a rendered page into the final HTML file: the app's markup goes
// inside <div id="app">, and links to the page's own chunks go in <head>.
// Head tags (title, meta) are added by Unhead separately.

const APP_DIV = /(<div id="app"[^>]*>)\s*(<\/div>)/;

// The template with the rendered app inside <div id="app"></div>. Throws
// when the template has no such div, since the app would have nowhere to go.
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

// Link tags for the files a page's modules need, skipping files the
// template already links. Scripts preload; stylesheets apply right away.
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

export { injectApp, injectHead, preloadLinks, type SsrManifest };
