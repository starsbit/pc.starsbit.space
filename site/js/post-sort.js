// Shared ordering choices for the blog and guestbook.
export function createPostSortControl(id) {
  const label = document.createElement('label');
  label.className = 'post-sort';
  label.htmlFor = id;
  label.append(document.createTextNode('Sort by:'));
  const select = document.createElement('select');
  select.id = id;
  for (const [value, text] of [['recent', 'Most recent'], ['favorites', 'Most favorites']]) {
    const option = document.createElement('option');
    option.value = value;
    option.textContent = text;
    select.appendChild(option);
  }
  label.appendChild(select);
  return { label, select };
}
