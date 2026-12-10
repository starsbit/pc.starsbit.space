How to add your own music tracks to Windows Media Player:

1. Copy your .mp3, .ogg, or .wav files into this folder (site/content/music/).
2. Open site/content/music.json and add an entry to "tracks", for example:

   {
     "id": "my-track",
     "title": "My Track Title",
     "artist": "Artist Name",
     "album": "Album Name",
     "src": "content/music/my-track.mp3"
   }

The Python server already supports HTTP byte-range streaming for smooth seeking!
