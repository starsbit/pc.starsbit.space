How to add your own photos and artwork to My Pictures:

1. Copy your .jpg, .jpeg, .png, .webp, or .gif files into this folder (site/content/gallery/).
2. Open site/content/gallery.json and add entries to the "items" array, for example:

   {
     "id": "my-photo",
     "title": "My Photo Title",
     "filename": "my-photo.jpg",
     "src": "content/gallery/my-photo.jpg",
     "date": "2026-12-10",
     "dimensions": "1600 x 1200",
     "album": "My Pictures",
     "caption": "Short caption shown in Filmstrip and Windows Picture and Fax Viewer."
   }

Note: While "items" is empty, My Pictures also includes a 1-click button to browse all 21 genuine Windows XP Sample Wallpapers.
