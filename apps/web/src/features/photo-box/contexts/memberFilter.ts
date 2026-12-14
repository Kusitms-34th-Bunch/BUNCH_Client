import { createContext } from 'react';
import { ALL_MEMBERS } from '@/shared/lib/photos/types';

/** 사진함에서 고른 멤버 필터. 사진 칸이 상세 주소에 실어 상세에서도 그 멤버 사진만 넘김(#782) */
export const MemberFilterContext = createContext<string>(ALL_MEMBERS);
