import os
from pathlib import Path
import re
import unittest
from unittest.mock import patch

from parse_issue import LABEL_MAP, ai_work_output, find_type, issue_output, pull_request_output


def parse_issue(body, title='[작업] 공통 페이지 틀'):
    with patch.dict(os.environ, ISSUE_BODY=body, ISSUE_TITLE=title, ISSUE_NUMBER='42'):
        return issue_output()


class IssueMetadataTests(unittest.TestCase):
    def test_every_template_option_produces_existing_metadata(self):
        template = (Path(__file__).parents[1] / 'ISSUE_TEMPLATE/issue.yml').read_text()
        options = re.findall(r'^        - (.+\(([a-z]+)\) - .+)$', template, re.MULTILINE)
        self.assertEqual({code for _, code in options}, set(LABEL_MAP))
        self.assertEqual(len(options), len(LABEL_MAP))
        for option, code in options:
            for newline in ('\n', '\r\n'):
                with self.subTest(code=code, newline=repr(newline)):
                    body = '\n'.join([
                        '### 작업 타입', '', option, '',
                        '### 브랜치 이름', '', 'page-shell', '',
                        '### 📌 작업 설명', '', '여러 줄', '설명', '',
                        '### 🛠️ 작업 목록', '', '- [ ] 구현', '',
                        '### ✅ 참고 자료 (선택)', '', '_No response_',
                    ]).replace('\n', newline)
                    result = parse_issue(body)
                    self.assertEqual(result['matched'], 'true')
                    self.assertEqual(result['branch_name'], f'42-{code}/page-shell')
                    self.assertEqual(result['issue_title'], f'[{code.capitalize()}] #42 - 공통 페이지 틀')
                    self.assertEqual(result['label'], LABEL_MAP[code]['name'])
                    self.assertEqual(result['label_color'], LABEL_MAP[code]['color'])
                    self.assertEqual(result['label_description'], LABEL_MAP[code]['description'])

    def test_legacy_form_and_branch_cleanup(self):
        for code in LABEL_MAP:
            with self.subTest(code=code):
                body = f'### 🌳 브랜치명 (Branch)\n\nPage Shell\n\n### 📂 브랜치 타입\n\n{code}'
                result = parse_issue(body, '공통 페이지 틀')
                self.assertEqual(result['branch_name'], f'42-{code}/page-shell')
                self.assertEqual(result['issue_title'], f'[{code.capitalize()}] #42 - 공통 페이지 틀')

    def test_existing_typed_title_is_preserved(self):
        body = '### 작업 타입\n\nfeat\n\n### 브랜치 이름\n\npage-shell'
        self.assertEqual(parse_issue(body, '[Feat] #42 - 기존 제목')['issue_title'], '[Feat] #42 - 기존 제목')

    def test_default_prefix_requires_a_subject(self):
        body = '### 작업 타입\n\nfeat\n\n### 브랜치 이름\n\npage-shell'
        for title in ('[작업] ', '[작업]', '[작업]   ', ''):
            with self.subTest(title=title):
                self.assertEqual(parse_issue(body, title)['matched'], 'false')

    def test_missing_empty_or_invalid_fields_do_not_match(self):
        for code, branch in [('unknown', 'page-shell'), ('', 'page-shell'), ('feat', ''), ('feat', '_No response_')]:
            with self.subTest(code=code, branch=branch):
                body = f'### 작업 타입\n\n{code}\n\n### 브랜치 이름\n\n{branch}\n\n### 📌 작업 설명\n\n본문'
                self.assertEqual(parse_issue(body)['matched'], 'false')
        self.assertEqual(parse_issue('### 📌 작업 설명\n\n내용')['matched'], 'false')

    def test_base_branch_is_optional_and_validated(self):
        def with_base(value):
            return parse_issue(
                '### 작업 타입\n\nfeat\n\n### 브랜치 이름\n\npage-shell\n\n'
                f'### 기준 브랜치 (선택)\n\n{value}\n\n### 📌 작업 설명\n\n본문'
            )

        for value, expected in [
            ('_No response_', ''),
            ('381-feat/bundle-place-pin-api', '381-feat/bundle-place-pin-api'),
            ('origin/381-feat/bundle-place-pin-api', '381-feat/bundle-place-pin-api'),
            ('`develop`', 'develop'),
        ]:
            with self.subTest(value=value):
                result = with_base(value)
                self.assertEqual(result['matched'], 'true')
                self.assertEqual(result['base_branch'], expected)

        for value in ('origin/', 'refs/heads/', 'main', 'origin/main', 'a b', 'feat/../x', 'feat/', '-x', 'a;rm -rf', 'x.lock', '$(id)'):
            with self.subTest(value=value):
                self.assertEqual(with_base(value)['matched'], 'false')

    def test_branch_name_keeps_only_safe_characters(self):
        for raw, expected in [('x$(id)', 'xid'), ('a;curl${IFS}e|sh', 'acurlifsesh'), ('a`b', 'ab'), ('Page Shell', 'page-shell')]:
            with self.subTest(raw=raw):
                body = f'### 작업 타입\n\nfeat\n\n### 브랜치 이름\n\n{raw}'
                self.assertEqual(parse_issue(body)['branch_name'], f'42-feat/{expected}')

    def test_form_without_base_field_keeps_default(self):
        body = '### 작업 타입\n\nfeat\n\n### 브랜치 이름\n\npage-shell'
        self.assertEqual(parse_issue(body)['base_branch'], '')

    def test_pr_type_rules_are_unchanged(self):
        for value in ('[Feat] 페이지 틀', 'feat(web): 페이지 틀', '42-feat/page-shell', 'feature'):
            with self.subTest(value=value):
                self.assertEqual(find_type(value), 'feat')
        self.assertIsNone(find_type('✨ Feature (feat) - 새 기능'))
        with patch.dict(os.environ, PR_TITLE='일반 제목', BRANCH_NAME='42-fix/page-shell'):
            self.assertEqual(pull_request_output()['label'], 'FIX')


class AiWorkTypeTests(unittest.TestCase):
    def ai_work(self, body='', labels=''):
        with patch.dict(os.environ, ISSUE_BODY=body, ISSUE_LABELS=labels):
            return ai_work_output()

    def test_form_type_then_label_then_fix(self):
        body = '### 작업 타입\n\nRefactor (refactor) - 코드 구조 개선\n\n### 브랜치 이름\n\nx\n'
        self.assertEqual(self.ai_work(body, 'FIX'), {'branch_type': 'refactor'})
        self.assertEqual(self.ai_work('본문만', 'AI,FEAT')['branch_type'], 'feat')
        self.assertEqual(self.ai_work('본문만', 'AI'), {'branch_type': 'fix'})

    def test_unknown_form_type_is_not_trusted(self):
        body = '### 작업 타입\n\nEvil (x;rm) - 이상한 값\n'
        self.assertEqual(self.ai_work(body, 'AI')['branch_type'], 'fix')


if __name__ == '__main__':
    unittest.main()
