"""Album pagination, publication boundaries, and deployment changelog tests."""
import json
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

from server.desktop_feed import ZukanFeed, recent_commits

ALBUM = '12345678-1234-1234-1234-123456789abc'
IMAGE = 'aaaaaaaa-1234-1234-1234-123456789abc'
OTHER = 'bbbbbbbb-1234-1234-1234-123456789abc'


class ZukanFeedTests(unittest.TestCase):
    def feed(self, album=ALBUM):
        return ZukanFeed(SimpleNamespace(zukan_album_id=album, zukan_api_key=''))

    def test_unconfigured_makes_no_upstream_request(self):
        feed = self.feed('')
        with patch.object(feed, '_read') as read:
            self.assertEqual(feed.items(), {'items': [], 'configured': False})
            read.assert_not_called()

    def test_pagination_filters_video_maps_pictures_and_caches(self):
        feed = self.feed()
        first = {'items': [{'id': IMAGE, 'media_type': 'image', 'original_filename': 'Hello.png',
                           'metadata': {'width': 640, 'height': 480}, 'tags': ['cat']},
                          {'id': OTHER, 'media_type': 'video'}],
                 'has_more': True, 'next_cursor': 'opaque+/='}
        second = {'items': [{'id': OTHER, 'media_type': 'gif'}], 'has_more': False}
        with patch.object(feed, '_read', side_effect=[(json.dumps(first).encode(), 'application/json'),
                                                    (json.dumps(second).encode(), 'application/json')]) as read:
            result = feed.items()
            self.assertEqual(len(result['items']), 2)
            item = result['items'][0]
            self.assertEqual(item['dimensions'], '640 x 480')
            self.assertEqual(item['title'], 'Hello.png')
            self.assertEqual(item['src'], f'/api/gallery/media/{IMAGE}/preview')
            self.assertIn('after=opaque%2B%2F%3D', read.call_args_list[1].args[0])
            self.assertEqual(feed.items(), result)
            self.assertEqual(read.call_count, 2)
        with patch.object(feed, '_read', return_value=(b'png', 'image/png')) as read:
            with self.assertRaises(LookupError):
                feed.image('cccccccc-1234-1234-1234-123456789abc', 'preview')
            read.assert_not_called()
            self.assertEqual(feed.image(IMAGE, 'preview'), (b'png', 'image/png'))

    def test_bad_cursor_does_not_publish_partial_album(self):
        feed = self.feed()
        with patch.object(feed, '_read', return_value=(b'{"items": [], "has_more": true}', 'application/json')):
            with self.assertRaises(ValueError):
                feed.items()
        self.assertEqual(feed._media_ids, set())

    def test_manifest_works_without_git(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root / 'content').mkdir()
            expected = {'version': 'abc', 'commits': [{'subject': 'Quote " and <tag>'}]}
            (root / 'content' / 'updates.json').write_text(json.dumps(expected))
            with patch('server.desktop_feed.subprocess.run') as run:
                self.assertEqual(recent_commits(root), expected)
                run.assert_not_called()
