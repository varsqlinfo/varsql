package com.varsql.db.ext.altibase;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.sql.Types;

import org.junit.jupiter.api.Test;

import com.varsql.core.db.DBVenderType;
import com.varsql.core.db.MetaControlFactory;

/**
 * Altibase 데이터 수정 : CLOB 은 안전하게 넣을 방법이 없어 고칠 수 없는 컬럼으로 둔다(다른 DB 는 고칠 수 있다).
 */
class AltibaseDataEditorTest {

	@Test
	void clobIsNotEditable() {
		AltibaseDataEditor editor = new AltibaseDataEditor(MetaControlFactory.getDbInstanceFactory(DBVenderType.ALTIBASE));
		assertFalse(editor.isEditableType(Types.CLOB));
		assertFalse(editor.isEditableType(Types.NCLOB));
		assertFalse(editor.isEditableType(Types.BLOB));
		assertTrue(editor.isEditableType(Types.VARCHAR));
	}
}
