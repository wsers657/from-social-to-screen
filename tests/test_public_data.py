"""Fenêtres comparables et actualisation atomique, sans appel réseau de test."""
import json
import tempfile
import unittest
from copy import deepcopy
from datetime import date, timedelta
from pathlib import Path
from unittest.mock import Mock, patch
from urllib.request import urlopen

from backend.public_data import load_public, normalize_days, refresh_snapshot
from backend.radar import compare_windows, get_radar
from backend.app import ROOT


class MeasurementTests(unittest.TestCase):
    def collection(self, days):
        end = date(2026, 11, 24)
        records = [{"published_at": (end-timedelta(days=index)).isoformat(), "value": 2 if index<days else 1}
                   for index in range(days*2)]
        return {"source": "wikimedia", "reference_day": end.isoformat(), "records": records}

    def test_four_horizons_use_exact_equal_consecutive_windows(self):
        for period, days in [('daily',1),('weekly',7),('monthly',30),('yearly',365)]:
            comparison = compare_windows(self.collection(days), period)
            self.assertEqual(comparison['current'], days*2)
            self.assertEqual(comparison['previous'], days)
            self.assertEqual(comparison['change_pct'], 100)
            self.assertEqual(comparison['current_start'], (date(2026,11,24)-timedelta(days=days-1)).isoformat())
            self.assertEqual(comparison['previous_end'], (date(2026,11,24)-timedelta(days=days)).isoformat())

    def test_half_values_round_away_from_zero_at_one_decimal(self):
        for current, expected in [(4090, 2.3), (3910, -2.3)]:
            collection=self.collection(1)
            collection['records'][0]['value']=current
            collection['records'][1]['value']=4000
            self.assertEqual(compare_windows(collection,'daily')['change_pct'],expected)

    def test_missing_day_and_zero_baseline_do_not_create_growth(self):
        collection = self.collection(7)
        collection['records'].pop()
        result = compare_windows(collection, 'weekly')
        self.assertIsNone(result['previous'])
        self.assertIsNone(result['change_pct'])
        self.assertEqual(result['previous_days'],6)
        collection=self.collection(1)
        collection['records'][-1]['value']=0
        result=compare_windows(collection,'daily')
        self.assertEqual(result['previous'],0)
        self.assertIsNone(result['change_pct'])

    def test_real_snapshot_replays_without_private_data_or_predicted_scores(self):
        collections=load_public(ROOT)
        self.assertEqual(len(collections),4)
        for collection in collections:
            self.assertFalse(collection['simulated'])
            self.assertEqual(len(collection['records']),730)
            self.assertTrue(collection['source_url'].startswith('https://wikimedia.org/api/rest_v1/metrics/pageviews/'))
        for period in ['daily','weekly','monthly','yearly']:
            result=get_radar(collections,period)
            self.assertEqual(result['filtered_count'],4)
            self.assertEqual(result['sources'],[{'id':'wikimedia','name':'Wikimedia'}])
            self.assertTrue(all(item['comparison']['current_days']==item['comparison']['days'] for item in result['trends']))
            self.assertTrue(all('score' not in item for item in result['trends']))


class SnapshotTests(unittest.TestCase):
    def row(self, **fields):
        return {'timestamp':'2026112400','project':'en.wikipedia','article':'Binge-watching',
                'agent':'user','access':'all-access','granularity':'daily','views':0,**fields}

    def test_invalid_provider_rows_are_rejected_and_zero_is_retained(self):
        start,end=date(2026,11,20),date(2026,11,24)
        self.assertEqual(normalize_days({'items':[self.row()]},'Binge-watching',start,end),[('2026-11-24',0)])
        for rows in [[self.row(views=None)],[self.row(views=True)],[self.row(agent='spider')],[self.row(),self.row()]]:
            with self.assertRaises(ValueError):
                normalize_days({'items':rows},'Binge-watching',start,end)

    def test_failed_refresh_preserves_the_entire_previous_snapshot(self):
        with tempfile.TemporaryDirectory() as directory:
            root=Path(directory); path=root/'data/public/wikimedia.json';path.parent.mkdir(parents=True)
            path.write_text('{"previous":"unchanged"}',encoding='utf-8')
            before=path.read_bytes()
            response=Mock();response.read.return_value=json.dumps({'items':[self.row()]}).encode()
            response.__enter__=Mock(return_value=response);response.__exit__=Mock(return_value=False)
            with patch('backend.public_data.urlopen',side_effect=[response,OSError('Fixture: unavailable')]):
                with self.assertRaises(OSError):
                    refresh_snapshot(root,'2026-11-24')
            self.assertEqual(path.read_bytes(),before)
