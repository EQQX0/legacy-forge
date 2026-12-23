// The two colors of every spawn egg: the shell and the spots.
(() => {
  const PSE = (globalThis.PSE ||= {});
  const read = text => Object.fromEntries(text.split(',').map(l => { const [mob, shell, spots] = l.trim().split(' '); return [mob, [parseInt(shell, 16), parseInt(spots, 16)]]; }));
  const COLORS = {
    // From the game's color table.
    ...read(`sheep e7e7e7 ffb5b5, ocelot efde7d 564434, squid 223b4d 708899, ghast f9f9f9 bcbcbc, zombie_pigman ea9393 4c7129, endermite 161616 6e6e6e,
    rabbit 995f40 734831, guardian 5a8272 f17d30, blaze f6b201 fff87e, spider 342d27 a80e0e, cave_spider 0c424e a80e0e, wolf d7d3d3 ceaf96,
    enderman 161616 000000, creeper 0da70b 000000, skeleton c1c1c1 494949, zombie 00afaf 799c65, pig f0a5a2 db635f, slime 51a03e 7ebf6e,
    silverfish 6e6e6e 303030, magma_cube 340000 fcfc00, cow 443626 a1a1a1, chicken a1a1a1 ff0000, mooshroom a00f10 b7b7b7, villager 563c33 bd8b72,
    bat 4c3e30 0f0f0f, witch 340000 51a03e, horse c09e7d eee500, polar_bear f2f2f2 959590`),
    // Mobs newer than that table, and the iron golem, have Java's colors.
    ...read(`cat efc88e 957256, dolphin 223b4d f9f9f9, donkey 534539 867566, drowned 8ff1d7 799c65, elder_guardian ceccba 747693, evocation_illager 959b9b 1e1c1a,
    husk 797061 e6cc94, llama c09e7d 995f40, mule 1b0200 51331d, panda e7e7e7 1b1b22, parrot 0da70b ff0000, phantom 43518a 88ff00,
    pillager 532f36 959b9b, pufferfish f6b201 37c3f2, ravager 757470 5b5049, salmon a00f10 0e8474, shulker 946794 4d3852, skeleton_horse 68684f e5e5d8,
    stray 617677 ddeaea, tropicalfish ef6915 fff9ef, turtle e7e7e7 00afaf, vex 7a90a4 e8edf1, vindication_illager 959b9b 275e61, wandering_trader 456296 eaa430,
    wither_skeleton 141414 474d4d, zombie_horse 315234 97c284, zombie_villager 563c33 799c65, villager_golem dbcdc2 74a332, fish c1a76a e5c48b`),
  };
  PSE.eggs = {
    COLORS,
    colors: mob => COLORS[String(mob).replace('minecraft:', '')] || null,
    // The egg in gray, one picture for the shell and one for the spots.
    shell: 'iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAACWUlEQVR42m2RS24jVwxFD1+9qleS3ElbDQF2EMDobMfIDiQtIjvpqT2UB96Al5NJPnDLgWy0Irnq/chMYsGDvhMSBA8ucSlffvsV3wWaNtC0LeYakhqxVooWqka0HrC8h/ovUgewAgpaHT6ECa6b0IQpPkxQ8cRoZFVohcYZlgeq7HF1h9RvWB3QUjEzfB+mSH9G05/hwoxCh4jRNHA4DrZ72vH58y8yHF+osUcJCEeQDJLxfT/BTT9A/wPF9SCBf75uDWC9XrPb7Xh4eDDwSPNJxrHQWKDzBWTE9yFQfKC4QJGe3//4asvlkjddXV1xfX2NmbHZbKwPPwoSwBfgFd+2Hd+S8ZoK7aw5gYvFAgDnHBcXFzw+PgIwnX1EyysmCRXB+cYzZuOYlD//+tuWyyWLxYKu63DOUUrBzABYrVY8P++s7SZUWrJ2ONc42i4wnX0AIIRwAmqtxBhJKTGfz0/XucYTkxGz4NSU0HVsn55svV7Tti0iQkqJGCOHw4H3Wq1WbLdPNoyJMVX8mBLa6GlBVU91GIbT/Pn5+dTHGBERTBV3GF4ZxniCcs4A5JwppfA9pZTADDHD7Y9HDq9HPs3ncnd3R86Zl5cX9vv9yfm9+83NDT9dXsq07wmtxx+HgTEfwV4A2G63tG37Xee3VzpgGjqiVnwqhcqIDnvET+X+/t7ewnqTmXF7ewvAz5cXYqVQasVqwVdVTBM1D4xDous6mZ2dsdls7H2I08lEJiEgqmitlBSpKeGrQq1KpaAKlUIcI+fnczk/h1IyKUW0VhxGzZn6P6w58x8DD3OEHbScbwAAAABJRU5ErkJggg==',
    spots: 'iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAACY0lEQVR42j2TbUokZxRGz/2oqm7HNK2TINgSEGcWlH3MFrI3l6K0iCLYoxGq6/24Nz/GZAOH53B45O8ff9HtC11PSF2BTagNuBlmhghkBNEb2RpRCu14pB1n2rLgLQXEMHN0mBAfyVREBDXFzYjoNJLoAQhkQiQWiddQRnV8GPFpRGwCBFVjvV7h7hyXI713UgT0E55AgtYuIL8A5gPDMNB7z1pLXl5estvtOD87JyJTzEhREkFS0ABfKpygqDnuA/NxyZubG9yd79+/5/v7P9JaY7vd8vLykmIqiZARSAv0WDotQMQYx4nMxMzYbre01qi1kMD19TWbzUbcDAGid3op+FwatSWJsl6fcHX1p9x8+5a9d97f32WeZ3prPB8OMg5OVYVMoneoFS0lKC1AlC+np3z9/SsRIaoq0zTh7kREvr6+JggAmUmPoLWGtkh6QKQgoqgamZlnZ2epqpgZu90OgN4bPYLPACCCgiCq1FozM/Pp6YmLiwseHh5knmfmeebu7k5Wq5UspdIiSAF1wwbHRRUVJTPZ7/esVitub29ls9lwfn6eb29v8vHxwXw8spSCT1Omivg4oOsJN7P/fKSUgpkxH2fGccz7+3seHx9TVUUgT9Zrnp+fMRVsNeAx4apG753aGtOn17Is1FrZ7/eUUhAVBh84HA5kJuqGy4DRcVUlMmi90Xqj1EJrlZ+Hn1JLJbLjw0CLJsuy5OlvK6FXpAXguKiQmUTE/0syglYbrdZUVaaTtQyjc3H1h7RypLckaicwHPIXIJMUEFV8GBimCREVM8UHQw16JIkRn3/oqfwLyhV8TprcNiYAAAAASUVORK5CYII=',
  };
})();
