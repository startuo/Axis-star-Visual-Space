# Earth silhouette source

`ne_110m_land.geojson` is the Natural Earth 1:110m land dataset, downloaded from the Natural Earth maintainers' vector repository:

https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_110m_land.geojson

Natural Earth map data are in the public domain: https://www.naturalearthdata.com/about/terms-of-use/

The build rasterizes this checked-in source into an equirectangular land mask and creates deterministic, spatially shuffled spherical targets. No map data or imagery are requested at runtime. The generated mask is a QA/source artifact; the website only loads the compact target buffer.
