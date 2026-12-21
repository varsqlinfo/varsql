/**
 * 최소 STOMP 1.2 클라이언트(백엔드 Spring simple broker 의 실시간 알림 구독용).
 * 기존 화면은 SockJS + stomp.js 를 썼다. SockJS 엔드포인트는 '{endpoint}/websocket' 으로
 * 일반 WebSocket 접속도 받으므로 라이브러리 없이 연결한다.
 */

export interface StompFrame {
  command: string;
  headers: Record<string, string>;
  body: string;
}

const NULL = '\0';

function escapeHeader(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/\r/g, '\\r').replace(/\n/g, '\\n').replace(/:/g, '\\c');
}

function unescapeHeader(value: string): string {
  return value.replace(/\\([\\rnc])/g, (_, ch: string) => ({ '\\': '\\', r: '\r', n: '\n', c: ':' })[ch] ?? ch);
}

/** 프레임 문자열 만들기 */
export function encodeFrame(command: string, headers: Record<string, string> = {}, body = ''): string {
  const lines = [command, ...Object.entries(headers).map(([key, value]) => `${escapeHeader(key)}:${escapeHeader(value)}`)];
  return `${lines.join('\n')}\n\n${body}${NULL}`;
}

/** 받은 데이터에서 프레임 읽기(하트비트 줄바꿈은 건너뜀). 한 메시지에 프레임이 여러 개일 수 있다 */
export function parseFrames(data: string): StompFrame[] {
  return data.split(NULL)
    .map((chunk) => chunk.replace(/^[\r\n]+/, ''))
    .filter((chunk) => chunk.length > 0)
    .map((chunk) => {
      const split = chunk.indexOf('\n\n');
      const head = split < 0 ? chunk : chunk.slice(0, split);
      const body = split < 0 ? '' : chunk.slice(split + 2);
      const [command, ...headerLines] = head.split(/\r?\n/);
      const headers: Record<string, string> = {};
      headerLines.forEach((line) => {
        const index = line.indexOf(':');
        if (index < 0) return;
        const key = unescapeHeader(line.slice(0, index));
        // 같은 헤더가 여러 번이면 처음 값(STOMP 1.2)
        if (!(key in headers)) headers[key] = unescapeHeader(line.slice(index + 1));
      });
      return { command, headers, body };
    });
}

export interface StompClientOptions {
  url: string;
  /** 연결이 끊기면 다시 연결할 때까지 기다리는 시간(ms). 0 이면 다시 연결하지 않는다 */
  reconnectDelay?: number;
  onConnect?: () => void;
  onError?: (message: string) => void;
  /** 테스트용 WebSocket 구현 */
  webSocketFactory?: (url: string) => WebSocket;
}

type Listener = (frame: StompFrame) => void;

export class StompClient {
  private socket: WebSocket | null = null;
  private connected = false;
  private active = false;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly subscriptions = new Map<string, { destination: string; listener: Listener }>();
  private nextId = 0;

  constructor(private readonly options: StompClientOptions) {}

  get isConnected(): boolean {
    return this.connected;
  }

  activate(): void {
    if (this.active) return;
    this.active = true;
    this.open();
  }

  deactivate(): void {
    this.active = false;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = null;
    if (this.socket && this.connected) this.send(encodeFrame('DISCONNECT'));
    this.socket?.close();
    this.socket = null;
    this.connected = false;
  }

  /** 구독. 연결 전이면 연결된 뒤에 보낸다. 돌려준 함수로 구독을 끊는다 */
  subscribe(destination: string, listener: Listener): () => void {
    const id = `sub-${this.nextId++}`;
    this.subscriptions.set(id, { destination, listener });
    if (this.connected) this.send(encodeFrame('SUBSCRIBE', { id, destination }));
    return () => {
      this.subscriptions.delete(id);
      if (this.connected) this.send(encodeFrame('UNSUBSCRIBE', { id }));
    };
  }

  private open(): void {
    const factory = this.options.webSocketFactory ?? ((url: string) => new WebSocket(url));
    const socket = factory(this.options.url);
    this.socket = socket;
    socket.onopen = () => {
      // 하트비트는 쓰지 않는다(simple broker 기본 설정)
      this.send(encodeFrame('CONNECT', { 'accept-version': '1.2,1.1', 'heart-beat': '0,0', host: location.host }));
    };
    socket.onmessage = (event: MessageEvent) => {
      if (typeof event.data !== 'string') return;
      parseFrames(event.data).forEach((frame) => this.handle(frame));
    };
    socket.onclose = () => {
      this.connected = false;
      if (this.socket === socket) this.socket = null;
      this.scheduleReconnect();
    };
  }

  private handle(frame: StompFrame): void {
    if (frame.command === 'CONNECTED') {
      this.connected = true;
      this.subscriptions.forEach(({ destination }, id) => this.send(encodeFrame('SUBSCRIBE', { id, destination })));
      this.options.onConnect?.();
    } else if (frame.command === 'MESSAGE') {
      this.subscriptions.get(frame.headers.subscription)?.listener(frame);
    } else if (frame.command === 'ERROR') {
      this.options.onError?.(frame.headers.message ?? frame.body);
    }
  }

  private scheduleReconnect(): void {
    const delay = this.options.reconnectDelay ?? 5000;
    if (!this.active || delay <= 0 || this.reconnectTimer) return;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (this.active) this.open();
    }, delay);
  }

  private send(frame: string): void {
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(frame);
  }
}

/** 백엔드 WebSocket 주소(SockJS 엔드포인트의 일반 WebSocket 경로) */
export function socketUrl(endpoint: string): string {
  const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
  const contextPath = (import.meta.env.VITE_CONTEXT_PATH ?? '/varsql').replace(/\/+$/, '');
  return `${protocol}//${location.host}${contextPath}${endpoint}/websocket`;
}
