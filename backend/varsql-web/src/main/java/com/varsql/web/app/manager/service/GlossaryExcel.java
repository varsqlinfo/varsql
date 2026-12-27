package com.varsql.web.app.manager.service;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import org.apache.poi.ss.usermodel.Cell;
import org.apache.poi.ss.usermodel.CellStyle;
import org.apache.poi.ss.usermodel.DataFormatter;
import org.apache.poi.ss.usermodel.FillPatternType;
import org.apache.poi.ss.usermodel.Font;
import org.apache.poi.ss.usermodel.IndexedColors;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.ss.usermodel.Workbook;
import org.apache.poi.ss.usermodel.WorkbookFactory;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;

import lombok.Getter;

/**
 * 용어집 엑셀 : 올릴 때 쓰는 템플릿을 만들고, 올린 파일을 읽어 검사한다.
 * 첫 시트의 1행은 머리글이고 2행부터 A 용어(필수), B 영문, C 약어, D 설명 순서로 읽는다.
 */
public final class GlossaryExcel {

	/** 한 번에 올릴 수 있는 행 수 */
	public static final int MAX_ROWS = 5000;
	/** 돌려주는 오류 수(더 있으면 자른다) */
	public static final int MAX_ERRORS = 100;

	public static final String ERROR_REQUIRED = "REQUIRED";
	public static final String ERROR_TOO_LONG = "TOO_LONG";
	public static final String ERROR_DUPLICATE = "DUPLICATE";

	private static final String[] FIELDS = { "word", "wordEn", "wordAbbr", "wordDesc" };
	/** GlossaryRequestDTO 의 @Size 와 같다 */
	private static final int[] MAX_LENGTH = { 500, 500, 500, 2000 };
	private static final String[] HEADERS = { "용어(word) *", "영문(wordEn)", "약어(wordAbbr)", "설명(wordDesc)" };
	private static final int[] WIDTHS = { 24, 24, 16, 60 };

	private GlossaryExcel() {
	}

	/** 읽은 한 행 */
	@Getter
	public static class WordRow {
		/** 엑셀의 행 번호(1 부터) */
		private final int row;
		private final String word;
		private final String wordEn;
		private final String wordAbbr;
		private final String wordDesc;

		WordRow(int row, String[] values) {
			this.row = row;
			this.word = values[0];
			this.wordEn = values[1];
			this.wordAbbr = values[2];
			this.wordDesc = values[3];
		}
	}

	/** 잘못된 칸. code : REQUIRED / TOO_LONG / DUPLICATE */
	@Getter
	public static class RowError {
		private final int row;
		private final String field;
		private final String code;
		/** TOO_LONG 이면 최대 길이, DUPLICATE 면 먼저 나온 행 번호 */
		private final int value;

		RowError(int row, String field, String code, int value) {
			this.row = row;
			this.field = field;
			this.code = code;
			this.value = value;
		}
	}

	@Getter
	public static class ParseResult {
		private final List<WordRow> rows = new ArrayList<>();
		private final List<RowError> errors = new ArrayList<>();
		/** 오류가 MAX_ERRORS 를 넘어 잘랐는지 */
		private boolean errorsTruncated;
		/** 행이 MAX_ROWS 를 넘었는지(넘으면 저장하지 않는다) */
		private boolean tooManyRows;

		private void addError(RowError error) {
			if (errors.size() < MAX_ERRORS) {
				errors.add(error);
			} else {
				errorsTruncated = true;
			}
		}

		public boolean isValid() {
			return errors.isEmpty() && !tooManyRows;
		}
	}

	/** 올릴 때 쓰는 빈 템플릿(xlsx). 첫 시트에 머리글, 둘째 시트에 작성 안내 */
	public static byte[] template() throws IOException {
		try (Workbook workbook = new XSSFWorkbook(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
			Sheet sheet = workbook.createSheet("용어집");
			Font bold = workbook.createFont();
			bold.setBold(true);
			CellStyle headerStyle = workbook.createCellStyle();
			headerStyle.setFont(bold);
			headerStyle.setFillForegroundColor(IndexedColors.GREY_25_PERCENT.getIndex());
			headerStyle.setFillPattern(FillPatternType.SOLID_FOREGROUND);

			Row header = sheet.createRow(0);
			for (int i = 0; i < HEADERS.length; i++) {
				Cell cell = header.createCell(i);
				cell.setCellValue(HEADERS[i]);
				cell.setCellStyle(headerStyle);
				sheet.setColumnWidth(i, WIDTHS[i] * 256);
			}
			sheet.createFreezePane(0, 1);

			Sheet guide = workbook.createSheet("작성 안내");
			String[] lines = {
				"1행(머리글)은 지우지 말고 2행부터 적습니다. 첫 시트만 읽습니다.",
				"A 용어(필수, 500자), B 영문(500자), C 약어(500자), D 설명(2000자)",
				"같은 용어가 이미 있으면 그 용어의 영문 / 약어 / 설명을 파일 값으로 바꾸고, 없으면 새로 추가합니다.",
				"한 파일에 같은 용어를 두 번 적을 수 없습니다. 빈 행은 건너뜁니다.",
				"한 번에 " + MAX_ROWS + "행까지 올릴 수 있습니다. 잘못된 행이 하나라도 있으면 아무것도 저장하지 않습니다.",
			};
			for (int i = 0; i < lines.length; i++) {
				guide.createRow(i).createCell(0).setCellValue(lines[i]);
			}
			guide.setColumnWidth(0, 110 * 256);

			workbook.write(out);
			return out.toByteArray();
		}
	}

	/** 올린 파일(xlsx / xls)을 읽고 검사한다. 엑셀 파일이 아니면 IOException */
	public static ParseResult parse(InputStream input) throws IOException {
		ParseResult result = new ParseResult();
		try (Workbook workbook = WorkbookFactory.create(input)) {
			if (workbook.getNumberOfSheets() == 0) {
				return result;
			}
			Sheet sheet = workbook.getSheetAt(0);
			DataFormatter formatter = new DataFormatter();
			/** 용어 → 먼저 나온 행 번호 */
			Map<String, Integer> seen = new HashMap<>();

			for (int index = 1; index <= sheet.getLastRowNum(); index++) {
				Row row = sheet.getRow(index);
				if (row == null) {
					continue;
				}
				String[] values = new String[FIELDS.length];
				boolean blank = true;
				for (int i = 0; i < FIELDS.length; i++) {
					Cell cell = row.getCell(i);
					values[i] = cell == null ? "" : formatter.formatCellValue(cell).trim();
					blank = blank && values[i].isEmpty();
				}
				if (blank) {
					continue;
				}
				int rowNumber = index + 1;
				if (result.rows.size() >= MAX_ROWS) {
					result.tooManyRows = true;
					break;
				}

				if (values[0].isEmpty()) {
					result.addError(new RowError(rowNumber, FIELDS[0], ERROR_REQUIRED, 0));
				} else {
					Integer first = seen.putIfAbsent(values[0], rowNumber);
					if (first != null) {
						result.addError(new RowError(rowNumber, FIELDS[0], ERROR_DUPLICATE, first));
					}
				}
				for (int i = 0; i < FIELDS.length; i++) {
					if (values[i].length() > MAX_LENGTH[i]) {
						result.addError(new RowError(rowNumber, FIELDS[i], ERROR_TOO_LONG, MAX_LENGTH[i]));
					}
				}
				result.rows.add(new WordRow(rowNumber, values));
			}
		} catch (IOException e) {
			throw e;
		} catch (Exception e) {
			// 엑셀이 아닌 파일, 암호가 걸린 파일 등
			throw new IOException("not a readable excel file : " + e.getMessage(), e);
		}
		return result;
	}
}
