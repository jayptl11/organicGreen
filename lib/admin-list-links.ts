export function adminDetailHref(path: string, listHref: string) {
  return listHref.includes("?") ? path + (path.includes("?") ? "&" : "?") + new URLSearchParams({ ve: listHref }) : path;
}

export function adminListReturn(value: string, listPath: string) {
  if (value.length > 1200 || !value.startsWith(listPath + "?") || /[\r\n\\]/.test(value)) return listPath;
  const url = new URL(value, "https://organicgreen.invalid");
  return url.pathname === listPath ? listPath + url.search : listPath;
}
