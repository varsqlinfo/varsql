import { describe, expect, it, vi } from 'vitest';
import { encodeFrame, parseFrames, StompClient } from '@/common/ws/stomp';
import { parseUserMessage } from '@/common/ws/useUserRealtime';

/** 테스트용 WebSocket: 보낸 프레임을 모으고, 서버 프레임을 흘려 넣는다 */
class FakeSocket {
  static OPEN = 1;
  readyState = 0;
  sent: string[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;
  send(data: string) {
    this.sent.push(data);
  }

  close() {
    this.readyState = 3;
    this.onclose?.();
  }

  open() {
    this.readyState = 1;
    this.onopen?.();
  }

  receive(data: string) {
    this.onmessage?.({ data });
  }
}

describe('STOMP 프레임', () => {
  it('헤더 값의 특수 문자를 이스케이프하고 NULL 로 끝낸다', () => {
    expect(encodeFrame('SUBSCRIBE', { id: 'a:b', destination: '/user/topic/1' })).toBe('SUBSCRIBE\nid:a\\cb\ndestination:/user/topic/1\n\n\0');
  });

  it('한 데이터에 들어온 여러 프레임과 하트비트 줄바꿈을 읽는다', () => {
    const frames = parseFrames('\nCONNECTED\nversion:1.2\n\n\0\nMESSAGE\nsubscription:sub-0\nx:a\\cb\n\n{"type":"NOTE"}\0');
    expect(frames.map((frame) => frame.command)).toEqual(['CONNECTED', 'MESSAGE']);
    expect(frames[1].headers).toEqual({ subscription: 'sub-0', x: 'a:b' });
    expect(frames[1].body).toBe('{"type":"NOTE"}');
  });

  it('알림 본문은 JSON 문자열을 한 번 더 감싼 경우도 읽는다', () => {
    expect(parseUserMessage('{"type":"NOTE"}')).toEqual({ type: 'NOTE' });
    expect(parseUserMessage(JSON.stringify('{"type":"USER_BLOCK"}'))).toEqual({ type: 'USER_BLOCK' });
    expect(parseUserMessage('not json')).toBeNull();
  });
});

describe('StompClient', () => {
  it('연결되면 구독을 보내고 구독 id 로 메시지를 전달한다', () => {
    vi.stubGlobal('WebSocket', FakeSocket);
    const socket = new FakeSocket();
    const onConnect = vi.fn();
    const client = new StompClient({ url: 'ws://x', webSocketFactory: () => socket as unknown as WebSocket, onConnect, reconnectDelay: 0 });
    const listener = vi.fn();
    client.subscribe('/user/topic/V1', listener);
    client.activate();
    socket.open();
    expect(socket.sent[0]).toMatch(/^CONNECT\n/);

    socket.receive('CONNECTED\nversion:1.2\n\n\0');
    expect(onConnect).toHaveBeenCalled();
    expect(socket.sent[1]).toBe('SUBSCRIBE\nid:sub-0\ndestination:/user/topic/V1\n\n\0');

    socket.receive('MESSAGE\nsubscription:sub-0\ndestination:/user/topic/V1\n\n{"type":"NOTE"}\0');
    socket.receive('MESSAGE\nsubscription:other\n\nignored\0');
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener.mock.calls[0][0].body).toBe('{"type":"NOTE"}');

    client.deactivate();
    expect(socket.sent.at(-1)).toMatch(/^DISCONNECT\n/);
    vi.unstubAllGlobals();
  });

  it('연결이 끊기면 다시 연결한다', () => {
    vi.useFakeTimers();
    vi.stubGlobal('WebSocket', FakeSocket);
    const sockets: FakeSocket[] = [];
    const client = new StompClient({
      url: 'ws://x',
      reconnectDelay: 1000,
      webSocketFactory: () => {
        const socket = new FakeSocket();
        sockets.push(socket);
        return socket as unknown as WebSocket;
      },
    });
    client.activate();
    sockets[0].close();
    expect(sockets).toHaveLength(1);
    vi.advanceTimersByTime(1000);
    expect(sockets).toHaveLength(2);

    // 끊은 뒤에는 다시 연결하지 않는다
    client.deactivate();
    vi.advanceTimersByTime(5000);
    expect(sockets).toHaveLength(2);
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('연결에 계속 실패하면 간격을 늘리고, 연결되면 처음 간격으로 돌아간다', () => {
    vi.useFakeTimers();
    vi.stubGlobal('WebSocket', FakeSocket);
    const sockets: FakeSocket[] = [];
    const client = new StompClient({
      url: 'ws://x',
      reconnectDelay: 1000,
      maxReconnectDelay: 4000,
      webSocketFactory: () => {
        const socket = new FakeSocket();
        sockets.push(socket);
        return socket as unknown as WebSocket;
      },
    });
    client.activate();

    // 세션이 끝나 연결이 거절되는 경우: 1초 → 2초 → 4초 → 4초(상한)
    expect(client.isPaused).toBe(false);
    [1000, 2000, 4000, 4000].forEach((delay) => {
      const count = sockets.length;
      sockets[count - 1].close();
      vi.advanceTimersByTime(delay - 1);
      expect(sockets).toHaveLength(count);
      vi.advanceTimersByTime(1);
      expect(sockets).toHaveLength(count + 1);
    });

    // 연결된 뒤 끊기면 처음 간격으로 다시 연결한다
    const last = sockets[sockets.length - 1];
    last.open();
    last.receive('CONNECTED\nversion:1.2\n\n\0');
    last.close();
    const count = sockets.length;
    vi.advanceTimersByTime(1000);
    expect(sockets).toHaveLength(count + 1);

    client.deactivate();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('재연결을 5번 실패하면 멈추고, resume 을 부르면 다시 연결한다', () => {
    vi.useFakeTimers();
    vi.stubGlobal('WebSocket', FakeSocket);
    const sockets: FakeSocket[] = [];
    const client = new StompClient({
      url: 'ws://x',
      reconnectDelay: 1000,
      maxReconnectDelay: 1000,
      webSocketFactory: () => {
        const socket = new FakeSocket();
        sockets.push(socket);
        return socket as unknown as WebSocket;
      },
    });
    client.activate();

    // 처음 연결 1번 + 재연결 5번
    for (let i = 0; i < 5; i += 1) {
      sockets[sockets.length - 1].close();
      vi.advanceTimersByTime(1000);
    }
    expect(sockets).toHaveLength(6);

    // 5번째 재연결도 실패하면 더 연결하지 않는다
    sockets[5].close();
    vi.advanceTimersByTime(600_000);
    expect(sockets).toHaveLength(6);
    expect(client.isPaused).toBe(true);

    // 통신이 되는 것을 확인하면 바로 다시 연결하고, 횟수도 처음부터 센다
    client.resume();
    expect(sockets).toHaveLength(7);
    expect(client.isPaused).toBe(false);
    client.resume();
    expect(sockets).toHaveLength(7);
    sockets[6].close();
    vi.advanceTimersByTime(1000);
    expect(sockets).toHaveLength(8);

    // 연결돼 있을 때 resume 은 아무 일도 하지 않는다
    sockets[7].open();
    sockets[7].receive('CONNECTED\nversion:1.2\n\n\0');
    client.resume();
    expect(sockets).toHaveLength(8);

    client.deactivate();
    client.resume();
    expect(sockets).toHaveLength(8);
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
});
