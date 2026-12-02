import { createContext } from 'react';

/** 관리 화면 틀(사이드바) 안인지. 본문용 받는 중 자리는 틀 안에서만 그림(처음 접속 때 틀 없이 화면 전체에 뜨지 않게) */
export const InAdminLayoutContext = createContext(false);
