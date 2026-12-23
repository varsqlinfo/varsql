// HugeRTE 의 모델 / 테마 / 아이콘 / 스킨 / 플러그인(CDN 없이 번들에 넣는다).
// 이 파일들은 전역 hugerte 에 자기를 등록하므로 본체(hugerte)를 읽은 뒤에 읽어야 한다 — LazyRichEditor 가 순서를 지킨다.
// 본체와 같은 파일에서 import 하면 빌드 결과에서 이쪽이 먼저 실행되어 'hugerte is not defined' 가 난다.
import 'hugerte/models/dom';
import 'hugerte/themes/silver';
import 'hugerte/icons/default';
import 'hugerte/skins/ui/oxide/skin.js';
import 'hugerte/skins/ui/oxide/content.js';
import 'hugerte/skins/ui/oxide-dark/skin.js';
import 'hugerte/skins/ui/oxide-dark/content.js';
import 'hugerte/skins/content/default/content.js';
import 'hugerte/skins/content/dark/content.js';
import 'hugerte/plugins/autolink';
import 'hugerte/plugins/code';
import 'hugerte/plugins/codesample';
import 'hugerte/plugins/image';
import 'hugerte/plugins/link';
import 'hugerte/plugins/lists';
import 'hugerte/plugins/searchreplace';
import 'hugerte/plugins/table';
