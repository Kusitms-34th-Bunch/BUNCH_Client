// oxlint JS 플러그인으로 싣는 저장소 자체 규칙 묶음
import { commentNounEnding } from '../rules/comment-noun-ending.js';
import { noLocationAssignRelative } from '../rules/no-location-assign-relative.js';
import { queryFnReturns } from '../rules/query-fn-returns.js';

export default {
  meta: { name: 'bunch' },
  rules: {
    'comment-noun-ending': commentNounEnding,
    'no-location-assign-relative': noLocationAssignRelative,
    'query-fn-returns': queryFnReturns,
  },
};
