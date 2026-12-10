import { useRouter } from "vue-router";

// One doc page, as the sidebar and the next and previous links show it.
type Doc = {
  path: string;
  title: string;
  group: string;
  order: number;
};

// The docs under one heading in the sidebar.
type DocGroup = {
  name: string;
  docs: Array<Doc>;
};

// Every page under /doc/, in its frontmatter's order.
function useDocList(): Array<Doc> {
  const docs: Array<Doc> = [];
  for (const route of useRouter().getRoutes()) {
    if (!route.path.startsWith("/doc/")) {
      continue;
    }
    docs.push({
      path: route.path,
      title: String(route.meta.title),
      group: String(route.meta.group),
      order: Number(route.meta.order),
    });
  }
  return docs.sort((first: Doc, second: Doc): number => {
    return first.order - second.order;
  });
}

// The docs under their headings, each heading where its first doc falls.
type DocGroupsInput = { docs: Array<Doc> };
function docGroups(input: DocGroupsInput): Array<DocGroup> {
  const groups: Array<DocGroup> = [];
  for (const doc of input.docs) {
    const last = groups.at(-1);
    if (last !== undefined && last.name === doc.group) {
      last.docs.push(doc);
      continue;
    }
    groups.push({ name: doc.group, docs: [doc] });
  }
  return groups;
}

export { docGroups, useDocList, type Doc, type DocGroup };
