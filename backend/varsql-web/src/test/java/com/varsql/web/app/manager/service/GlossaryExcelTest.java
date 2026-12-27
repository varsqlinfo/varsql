package com.varsql.web.app.manager.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;

import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.ss.usermodel.Workbook;
import org.apache.poi.ss.usermodel.WorkbookFactory;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.junit.jupiter.api.Test;

class GlossaryExcelTest {

	/** 머리글 + 주어진 행으로 xlsx 를 만든다(null 칸은 만들지 않는다) */
	private static byte[] workbook(Object[]... rows) throws IOException {
		try (Workbook workbook = new XSSFWorkbook(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
			Sheet sheet = workbook.createSheet();
			sheet.createRow(0).createCell(0).setCellValue("용어");
			for (int i = 0; i < rows.length; i++) {
				if (rows[i] == null) {
					continue;
				}
				Row row = sheet.createRow(i + 1);
				for (int c = 0; c < rows[i].length; c++) {
					Object value = rows[i][c];
					if (value instanceof Number number) {
						row.createCell(c).setCellValue(number.doubleValue());
					} else if (value != null) {
						row.createCell(c).setCellValue(String.valueOf(value));
					}
				}
			}
			workbook.write(out);
			return out.toByteArray();
		}
	}

	private static GlossaryExcel.ParseResult parse(byte[] bytes) throws IOException {
		return GlossaryExcel.parse(new ByteArrayInputStream(bytes));
	}

	@Test
	void templateHasHeaderAndNoRows() throws IOException {
		byte[] template = GlossaryExcel.template();
		try (Workbook workbook = WorkbookFactory.create(new ByteArrayInputStream(template))) {
			assertEquals(2, workbook.getNumberOfSheets());
			assertTrue(workbook.getSheetAt(0).getRow(0).getCell(0).getStringCellValue().contains("용어"));
			assertEquals(4, workbook.getSheetAt(0).getRow(0).getLastCellNum());
		}
		GlossaryExcel.ParseResult result = parse(template);
		assertTrue(result.isValid());
		assertTrue(result.getRows().isEmpty());
	}

	@Test
	void readsRowsSkippingHeaderAndBlankRows() throws IOException {
		GlossaryExcel.ParseResult result = parse(workbook(
				new Object[] { " 고객 ", "customer", "CUST", "고객 설명" },
				null,
				new Object[] { "", "", "", "" },
				new Object[] { "주문", null, null, null },
				new Object[] { 2026, 12, null, null }));

		assertTrue(result.isValid());
		assertEquals(3, result.getRows().size());
		GlossaryExcel.WordRow first = result.getRows().get(0);
		assertEquals(2, first.getRow());
		assertEquals("고객", first.getWord());
		assertEquals("customer", first.getWordEn());
		assertEquals("CUST", first.getWordAbbr());
		assertEquals("고객 설명", first.getWordDesc());
		assertEquals(5, result.getRows().get(1).getRow());
		assertEquals("", result.getRows().get(1).getWordEn());
		// 숫자 칸은 화면에 보이는 글자로 읽는다
		assertEquals("2026", result.getRows().get(2).getWord());
		assertEquals("12", result.getRows().get(2).getWordEn());
	}

	@Test
	void reportsRequiredTooLongAndDuplicateWithRowNumbers() throws IOException {
		GlossaryExcel.ParseResult result = parse(workbook(
				new Object[] { "고객", "customer" },
				new Object[] { "", "no word" },
				new Object[] { "고객", "again" },
				new Object[] { "긴 설명", "a".repeat(501), null, "d".repeat(2001) }));

		assertFalse(result.isValid());
		assertEquals(4, result.getErrors().size());
		GlossaryExcel.RowError required = result.getErrors().get(0);
		assertEquals(3, required.getRow());
		assertEquals("word", required.getField());
		assertEquals(GlossaryExcel.ERROR_REQUIRED, required.getCode());
		GlossaryExcel.RowError duplicate = result.getErrors().get(1);
		assertEquals(4, duplicate.getRow());
		assertEquals(GlossaryExcel.ERROR_DUPLICATE, duplicate.getCode());
		assertEquals(2, duplicate.getValue());
		assertEquals("wordEn", result.getErrors().get(2).getField());
		assertEquals(500, result.getErrors().get(2).getValue());
		assertEquals("wordDesc", result.getErrors().get(3).getField());
		assertEquals(GlossaryExcel.ERROR_TOO_LONG, result.getErrors().get(3).getCode());
		assertEquals(2000, result.getErrors().get(3).getValue());
	}

	@Test
	void tooManyRowsAndTooManyErrorsAreFlagged() throws IOException {
		Object[][] many = new Object[GlossaryExcel.MAX_ROWS + 1][];
		for (int i = 0; i < many.length; i++) {
			many[i] = new Object[] { "w" + i };
		}
		GlossaryExcel.ParseResult tooMany = parse(workbook(many));
		assertTrue(tooMany.isTooManyRows());
		assertFalse(tooMany.isValid());
		assertEquals(GlossaryExcel.MAX_ROWS, tooMany.getRows().size());

		Object[][] bad = new Object[GlossaryExcel.MAX_ERRORS + 5][];
		for (int i = 0; i < bad.length; i++) {
			bad[i] = new Object[] { "", "x" };
		}
		GlossaryExcel.ParseResult errors = parse(workbook(bad));
		assertEquals(GlossaryExcel.MAX_ERRORS, errors.getErrors().size());
		assertTrue(errors.isErrorsTruncated());
	}

	@Test
	void notExcelFileIsRejected() {
		assertThrows(IOException.class, () -> parse("word,wordEn\n고객,customer".getBytes(StandardCharsets.UTF_8)));
		assertThrows(IOException.class, () -> parse(new byte[0]));
	}
}
