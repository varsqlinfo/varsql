package com.varsql.web.app.ai.sql;

import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.varsql.web.constants.ResourceConfigConstants;
import com.varsql.web.model.entity.ai.AiChatMessageEntity;
import com.varsql.web.repository.ai.AiChatMessageRepository;

import lombok.RequiredArgsConstructor;

/**
 * AI SQL 대화 이력 저장 / 조회. 사용자(viewid) + 접속 db(vconnid) 가 대화방 하나다. 다른 사용자의 대화는 읽지 못한다.
 */
@Service
@RequiredArgsConstructor
public class AiChatMessageService {

	private static final ObjectMapper MAPPER = new ObjectMapper();

	private static final DateTimeFormatter TIME_FORMAT = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");

	private static final int MAX_PAGE_SIZE = 100;

	private final AiChatMessageRepository repository;

	/** 마지막으로 쓴 저장 시각 */
	private LocalDateTime lastTime;

	/**
	 * 저장 시각. DB 정밀도와 같게 밀리초까지만 쓰고, 앞선 메시지보다 항상 뒤가 되게 한다(대화 순서와 쪽 나누기 기준).
	 */
	private synchronized LocalDateTime nextTime() {
		LocalDateTime now = LocalDateTime.now().truncatedTo(java.time.temporal.ChronoUnit.MILLIS);
		if (lastTime != null && !now.isAfter(lastTime)) {
			now = lastTime.plusNanos(1_000_000);
		}
		lastTime = now;
		return now;
	}

	/** 이미 있는 ID 인지(같은 요청을 두 번 보냈는지) */
	public boolean exists(String messageId) {
		return repository.existsById(messageId);
	}

	/** 질문 저장(응답 대기) */
	@Transactional(transactionManager = ResourceConfigConstants.APP_TRANSMANAGER, rollbackFor = Throwable.class)
	public AiChatMessageEntity saveQuestion(String viewid, String vconnid, String messageId, String kind, JsonNode content) {
		return repository.save(newMessage(messageId, viewid, vconnid, AiChatMessageEntity.ROLE_USER, kind, content, null,
				AiChatMessageEntity.STATUS_PENDING, 0));
	}

	/** 답 저장 + 질문 완료 */
	@Transactional(transactionManager = ResourceConfigConstants.APP_TRANSMANAGER, rollbackFor = Throwable.class)
	public AiChatMessageEntity saveAnswer(String viewid, String vconnid, String questionId, String messageId, String kind, String modelId,
			JsonNode content, int tokenCount) {
		AiChatMessageEntity answer = repository.save(newMessage(messageId, viewid, vconnid, AiChatMessageEntity.ROLE_ASSISTANT, kind, content,
				modelId, AiChatMessageEntity.STATUS_COMPLETED, tokenCount));
		updateStatus(questionId, AiChatMessageEntity.STATUS_COMPLETED);
		return answer;
	}

	/** 질문을 실패로 남긴다 */
	@Transactional(transactionManager = ResourceConfigConstants.APP_TRANSMANAGER, rollbackFor = Throwable.class)
	public void failQuestion(String questionId) {
		updateStatus(questionId, AiChatMessageEntity.STATUS_FAILED);
	}

	private void updateStatus(String messageId, String status) {
		repository.findById(messageId).ifPresent(message -> {
			message.setStatus(status);
			repository.save(message);
		});
	}

	/** 내 대화방의 메시지 한 건(없거나 다른 대화방이면 null) */
	public AiChatMessageEntity find(String viewid, String vconnid, String messageId) {
		if (messageId == null || messageId.isEmpty()) {
			return null;
		}
		AiChatMessageEntity message = repository.findById(messageId).orElse(null);
		if (message == null || !viewid.equals(message.getViewid()) || !vconnid.equals(message.getVconnid())) {
			return null;
		}
		return message;
	}

	/** 최근 메시지(오래된 것부터). 다음 질문의 이전 대화로 쓴다 */
	public List<AiChatMessageEntity> recent(String viewid, String vconnid, int count) {
		List<AiChatMessageEntity> list = new ArrayList<>(repository.findLatest(viewid, vconnid, PageRequest.of(0, count)));
		Collections.reverse(list);
		return list;
	}

	/**
	 * 대화 이력 한 쪽(쪽 안은 오래된 것부터). cursor 가 없으면 최신 쪽, 있으면 그 메시지보다 이전 쪽.
	 */
	public Map<String, Object> page(String viewid, String vconnid, Integer limit, String cursor, java.util.function.Function<String, String> modelName) {
		int size = limit == null || limit <= 0 ? 30 : Math.min(limit, MAX_PAGE_SIZE);
		List<AiChatMessageEntity> list;
		AiChatMessageEntity base = find(viewid, vconnid, cursor);
		if (base != null) {
			list = repository.findOlder(viewid, vconnid, base.getRegDt(), base.getMessageId(), PageRequest.of(0, size + 1));
		} else {
			list = repository.findLatest(viewid, vconnid, PageRequest.of(0, size + 1));
		}
		list = new ArrayList<>(list);
		boolean hasMore = list.size() > size;
		if (hasMore) {
			list = list.subList(0, size);
		}
		Collections.reverse(list);

		List<Map<String, Object>> items = new ArrayList<>();
		Map<String, String> names = new LinkedHashMap<>();
		for (AiChatMessageEntity message : list) {
			Map<String, Object> item = new LinkedHashMap<>();
			item.put("messageId", message.getMessageId());
			item.put("role", message.getRole());
			item.put("kind", message.getKind());
			item.put("modelId", message.getModelId());
			item.put("modelName", message.getModelId() == null ? null : names.computeIfAbsent(message.getModelId(), id -> {
				String name = modelName.apply(id);
				return name == null ? "" : name;
			}));
			item.put("content", content(message));
			item.put("status", message.getStatus());
			item.put("tokenCount", message.getTokenCount());
			item.put("regDt", formatTime(message.getRegDt()));
			items.add(item);
		}

		Map<String, Object> result = new LinkedHashMap<>();
		result.put("items", items);
		result.put("hasMore", hasMore);
		result.put("nextCursor", hasMore && !list.isEmpty() ? list.get(0).getMessageId() : null);
		return result;
	}

	/** 대화 초기화. 지운 메시지 수 */
	@Transactional(transactionManager = ResourceConfigConstants.APP_TRANSMANAGER, rollbackFor = Throwable.class)
	public int reset(String viewid, String vconnid) {
		return repository.deleteRoom(viewid, vconnid);
	}

	/** 저장된 내용(JSON). 읽을 수 없으면 빈 객체 */
	public static JsonNode content(AiChatMessageEntity message) {
		try {
			JsonNode node = message.getContent() == null ? null : MAPPER.readTree(message.getContent());
			return node != null && node.isObject() ? node : MAPPER.createObjectNode();
		} catch (Exception e) {
			return MAPPER.createObjectNode();
		}
	}

	public static String formatTime(LocalDateTime time) {
		return time == null ? null : time.format(TIME_FORMAT);
	}

	private AiChatMessageEntity newMessage(String messageId, String viewid, String vconnid, String role, String kind, JsonNode content,
			String modelId, String status, int tokenCount) {
		AiChatMessageEntity message = new AiChatMessageEntity();
		message.setMessageId(messageId);
		message.setViewid(viewid);
		message.setVconnid(vconnid);
		message.setRole(role);
		message.setKind(kind);
		message.setContent(content == null ? "{}" : content.toString());
		message.setModelId(modelId);
		message.setStatus(status);
		message.setTokenCount(tokenCount);
		message.setRegDt(nextTime());
		return message;
	}
}
