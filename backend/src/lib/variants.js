export function productNameForOrder(name, options) {
  const values = Array.isArray(options)
    ? options.filter((option) => option && typeof option.name === 'string' && typeof option.value === 'string')
    : [];
  return values.length
    ? `${name} (${values.map((option) => `${option.name}: ${option.value}`).join(', ')})`
    : name;
}
