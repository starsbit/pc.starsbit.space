"""Deployment changelog tests."""
import json
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

from server.desktop_feed import recent_commits



class ChangelogTests(unittest.TestCase):
    def test_manifest_works_without_git(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root / 'content').mkdir()
            expected = {'version': 'abc', 'commits': [{'subject': 'Quote " and <tag>'}]}
            (root / 'content' / 'updates.json').write_text(json.dumps(expected))
            with patch('server.desktop_feed.subprocess.run') as run:
                self.assertEqual(recent_commits(root), expected)
                run.assert_not_called()
