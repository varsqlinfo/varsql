package com.varsql.web.app.manager.service;


import org.springframework.data.domain.Page;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.varsql.web.constants.ResourceConfigConstants;
import com.varsql.web.dto.user.GlossaryRequestDTO;
import com.varsql.web.model.entity.app.GlossaryEntity;
import com.varsql.web.repository.app.GlossaryEntityRepository;
import com.varsql.web.repository.spec.GlossarySpec;
import com.varsql.web.util.VarsqlUtils;
import com.daracl.common.app.beans.ResponseResult;
import com.daracl.common.app.beans.SearchParameter;

import lombok.RequiredArgsConstructor;


/**
 * -----------------------------------------------------------------------------
* @fileName		: GlossaryServiceImpl.java
* @desc		: 용어집 
* @author	: ytkim
*-----------------------------------------------------------------------------
  DATE			AUTHOR			DESCRIPTION
*-----------------------------------------------------------------------------
*2018. 7. 19. 			ytkim			최초작성

*-----------------------------------------------------------------------------
 */
@Service
@RequiredArgsConstructor
public class GlossaryServiceImpl{
	
	private final GlossaryEntityRepository glossaryEntityRepository;
	
	/**
	 * @method  : selectGlossaryList
	 * @desc : 용어집 보기.
	 * @author   : ytkim
	 * @date   : 2020. 4. 27. 
	 * @param searchParameter
	 * @return
	 */
	public ResponseResult selectGlossaryList(SearchParameter searchParameter) {
		
		Page<GlossaryEntity> result = glossaryEntityRepository.findAll(
			GlossarySpec.searchField(searchParameter)
			, VarsqlUtils.convertSearchInfoToPage(searchParameter)
		);
		
		return VarsqlUtils.getResponseResult(result, searchParameter);
	}

	/**
	 * @method  : saveGlossaryInfo
	 * @desc : 저장
	 * @author   : ytkim
	 * @date   : 2020. 4. 27. 
	 * @param glossaryInfo
	 * @return
	 */
	public ResponseResult saveGlossaryInfo(GlossaryRequestDTO glossaryInfo) {
		
		GlossaryEntity entity = glossaryInfo.toEntity();
		
		entity = glossaryEntityRepository.save(entity);
		
		return VarsqlUtils.getResponseResultItemOne(1);
	}
	
	/**
	 * @method  : deleteGlossaryInfo
	 * @desc : 삭제
	 * @author   : ytkim
	 * @date   : 2020. 4. 27. 
	 * @param wordIdx
	 * @return
	 */
	@Transactional(value=ResourceConfigConstants.APP_TRANSMANAGER, rollbackFor=Exception.class)
	public ResponseResult deleteGlossaryInfo(String wordIdx) {
		if(!glossaryEntityRepository.existsById(Long.valueOf(wordIdx))) {
			return VarsqlUtils.failResult(com.daracl.common.constants.ResultStatusCode.NOT_FOUND, null, "glossary not found : " + wordIdx);
		}
		glossaryEntityRepository.deleteByWordIdx(Long.valueOf(wordIdx));
		return VarsqlUtils.getResponseResultItemOne(1);
	}
	
	
	/**
	 * 엑셀로 올린 용어를 저장한다. 같은 용어가 이미 있으면 영문 / 약어 / 설명을 바꾸고 없으면 추가한다.
	 * 잘못된 행이 하나라도 있으면 저장하지 않고 오류 목록만 돌려준다.
	 * @return inserted, updated, errors(행 번호 / 필드 / 코드), errorsTruncated, tooManyRows
	 */
	@Transactional(value=ResourceConfigConstants.APP_TRANSMANAGER, rollbackFor=Exception.class)
	public java.util.Map<String, Object> uploadGlossary(GlossaryExcel.ParseResult parsed) {
		java.util.Map<String, Object> result = new java.util.LinkedHashMap<>();
		int inserted = 0;
		int updated = 0;

		if (parsed.isValid()) {
			java.util.List<GlossaryExcel.WordRow> rows = parsed.getRows();
			// 있는 용어를 나눠서 찾는다(IN 조건 크기 제한). 같은 용어가 여러 건이면 먼저 만든 것을 바꾼다
			java.util.Map<String, GlossaryEntity> existing = new java.util.HashMap<>();
			for (int from = 0; from < rows.size(); from += 500) {
				java.util.List<String> words = rows.subList(from, Math.min(from + 500, rows.size())).stream().map(GlossaryExcel.WordRow::getWord).toList();
				for (GlossaryEntity entity : glossaryEntityRepository.findByWordIn(words)) {
					GlossaryEntity first = existing.get(entity.getWord());
					if (first == null || entity.getWordIdx() < first.getWordIdx()) {
						existing.put(entity.getWord(), entity);
					}
				}
			}

			java.util.List<GlossaryEntity> saves = new java.util.ArrayList<>();
			for (GlossaryExcel.WordRow row : rows) {
				GlossaryEntity entity = existing.get(row.getWord());
				if (entity == null) {
					entity = GlossaryEntity.builder().word(row.getWord()).build();
					inserted++;
				} else {
					updated++;
				}
				entity.setWordEn(row.getWordEn());
				entity.setWordAbbr(row.getWordAbbr());
				entity.setWordDesc(row.getWordDesc());
				saves.add(entity);
			}
			glossaryEntityRepository.saveAll(saves);
		}

		result.put("inserted", inserted);
		result.put("updated", updated);
		result.put("errors", parsed.getErrors());
		result.put("errorsTruncated", parsed.isErrorsTruncated());
		result.put("tooManyRows", parsed.isTooManyRows());
		return result;
	}
}