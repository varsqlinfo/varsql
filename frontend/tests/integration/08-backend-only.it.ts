import { describe, expect, it } from 'vitest';
import { rawRequest } from '@/http/axios';
import * as managerApis from '@/pages/manager/apis';
import * as mainApis from '@/pages/user/main/apis';
import * as prefApis from '@/pages/user/preferences/apis';
import { loginAs, note, outcome, Q, readState, track } from './support';

/*
 * 화면(src)의 API 모듈이 부르지 않는 Backend 엔드포인트.
 * 화면 함수가 없으므로 주소로 직접 부르고(GET, 부작용 없는 것만) 실제 응답을 기록한다.
 */
const pref = track('pages/user/preferences/apis', prefApis);
const manager = track('pages/manager/apis', managerApis);
const state = () => readState();

interface Raw {
  status: number;
  type: string;
  code: number | undefined;
  keys: string;
}

async function get(url: string, params?: Record<string, unknown>): Promise<Raw> {
  const response = await rawRequest({ url: `/varsql/api${url}`, method: 'get', baseURL: '', params, validateStatus: () => true });
  const data = response.data as { header?: { resultCode?: number }; body?: Record<string, unknown> } | undefined;
  return { status: response.status, type: String(response.headers['content-type'] ?? ''), code: data?.header?.resultCode, keys: Object.keys(data?.body ?? {}).join(',') };
}

const text = (raw: Raw) => `http ${raw.status}, resultCode ${String(raw.code)}, body 키 [${raw.keys}], ${raw.type.split(';')[0]}`;

describe('화면이 쓰지 않는 Backend API', () => {
  it('관리자 영역', async () => {
    await loginAs('admin');
    const dbTypes = await get('/admin/db-types');
    note('GET /api/admin/db-types', 'backend-only', '화면은 /api/admin/drivers/db-types 를 쓴다', dbTypes.code === 200, text(dbTypes));
    const drivers = await get('/admin/databases/drivers', { dbType: 'h2' });
    note('GET /api/admin/databases/drivers', 'backend-only', 'DB 종류별 드라이버', drivers.status === 200, text(drivers));
  });

  it('매니저 영역: 실행 이력 상세, 게시글 내용', async () => {
    await loginAs('manager');
    const contents = await get(`/manager/boards/${String(state().testdb)}/articles/${String(state().articleId)}/contents`);
    note('GET /api/manager/boards/{boardCode}/articles/{articleId}/contents', 'backend-only', '글 내용만(화면은 상세 API 의 contents 를 쓴다)', contents.status === 200, text(contents));
    // 작업 실행 이력 번호로 사용자 영역의 실행 이력 상세를 본다
    const history = await manager.fetchTaskHistory('sql', String(state().sqlTaskId), Q);
    const histSeq = (history.list[0] as unknown as { histSeq?: number } | undefined)?.histSeq;
    if (histSeq !== undefined) {
      const detail = await outcome(() => pref.fetchBatchHistory(histSeq));
      note('pages/user/preferences/apis#fetchBatchHistory', 'normal', 'SQL Task 실행 이력 상세', detail.ok, detail.ok ? `키 ${Object.keys(detail.value ?? {}).join(',').slice(0, 100)}` : `resultCode ${detail.error.resultCode}`);
    } else {
      note('pages/user/preferences/apis#fetchBatchHistory', 'normal', 'SQL Task 실행 이력 상세', false, '실행 이력이 없어 확인하지 못함');
    }
  });

  it('작업 화면 / 파일 영역', async () => {
    await loginAs('user');
    const conuid = (await mainApis.fetchConnections()).find((item) => item.name.toLowerCase().includes('test'))!.conuid;
    expect(conuid).toBeTruthy();
    const workspace = await get(`/databases/${conuid}`);
    note('GET /api/databases/{conuid}', 'backend-only', '화면은 /api/databases/{conuid}/workspace 를 쓴다', workspace.status === 200, text(workspace));
    const template = await get(`/databases/${conuid}/utils/sql-template`, { templateType: 'selectStar' });
    note('GET /api/databases/{conuid}/utils/sql-template', 'backend-only', '옛 SQL 템플릿', template.status === 200, text(template));
    const boardContents = await get(`/databases/${conuid}/board/articles/${String(state().articleId)}/contents`);
    note('GET /api/databases/{conuid}/board/articles/{articleId}/contents', 'backend-only', '글 내용만', boardContents.status === 200, text(boardContents));
    const progress = await get('/progress/no-such-progress-uid');
    note('GET /api/progress/{progressUid}', 'backend-only', '진행 상태(없는 uid)', progress.status === 200, text(progress));
    const image = await get('/files/images/no-such-file');
    note('GET /api/files/images/{fileId}', 'backend-only', '이미지 보기(없는 파일)', image.status === 200 || image.status === 404, text(image));
    const fileDownload = await get('/files/download', { contId: 'none', fileId: 'no-such-file' });
    note('GET /api/files/download', 'backend-only', '옛 다운로드 주소(없는 파일)', fileDownload.status === 200 || fileDownload.status === 404, text(fileDownload));
  });
});
