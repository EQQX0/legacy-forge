// Whether a file belongs in a file box, going by the box's accept list.
(() => {
  const PSE = (globalThis.PSE ||= {});
  PSE.drop = {
    fits: (accept, name, type) => accept.split(',').map(a => a.trim().toLowerCase()).some(a =>
      a[0] === '.' ? name.toLowerCase().endsWith(a) : a.endsWith('/*') ? type.startsWith(a.slice(0, -1)) : type === a),
  };
})();
