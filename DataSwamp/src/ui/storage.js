// Match each silhouette to its full-size model in the room.
const art = {
  floppy: 'M4 2h20l4 4v20H4ZM9 2v8h13V2M9 26V15h14v11M18 5v2M12 19h8',
  cd: 'M28 14a12 12 0 1 1-24 0 12 12 0 1 1 24 0ZM19 14a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM8 12q1-5 6-6m10 10q-1 5-6 6',
  tape: 'M2 4h28v20H2ZM6 24l2-5h16l2 5M13 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM25 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM13 12h6',
  hdd: 'M6 2h20v24H6ZM22 12a6 6 0 1 1-6-6q5 0 6 6ZM16 12l7 9m-13 1h5',
  usb: 'M3 7h17v14H3ZM20 9h9v10h-9M25 12h-1m1 4h-1M7 14h8',
  ssd: 'M2 6h25v16H2ZM6 10h6v8H6ZM16 10h6v8h-6ZM27 9h3m-3 5h3m-3 5h3',
  cloud: 'M9 22a6 6 0 0 1-1-12 8 8 0 0 1 16 1 5.5 5.5 0 0 1 0 11ZM16 19v-9m-4 4 4-4 4 4',
};

export function storageIcon(weapon) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 32 28');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(svg.namespaceURI, 'path');
  path.setAttribute('d', art[weapon.id]);
  svg.append(path);
  return svg;
}
