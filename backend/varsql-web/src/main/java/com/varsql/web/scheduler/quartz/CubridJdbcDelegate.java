package com.varsql.web.scheduler.quartz;

import java.io.ByteArrayOutputStream;
import java.sql.Blob;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;

import org.quartz.impl.jdbcjobstore.StdJDBCDelegate;

/**
 * CUBRID 용 Quartz JDBC delegate.
 *
 * <pre>
 * Quartz 의 CUBRIDDelegate 는 c3p0 와 CUBRID 드라이버 클래스(CUBRIDConnection)를 직접 쓴다.
 * VarSQL 은 c3p0 를 쓰지 않고 드라이버도 설치 화면에서 올려 별도 클래스 로더로 읽으므로
 * NoClassDefFoundError(com/mchange/v2/c3p0/C3P0ProxyConnection)로 서버가 뜨지 않는다(2026-12-25 CUBRID 11.3 에서 발생).
 * CUBRID 는 BLOB 칼럼에 setBytes 로 값을 넣지 못해 Blob 객체가 필요하므로, 표준 JDBC 의 createBlob 으로 넣는다.
 * 읽는 쪽은 StdJDBCDelegate 가 이미 rs.getBlob 을 쓴다.
 * CUBRID 는 boolean 형이 없고 BIT(1) 칼럼에 setBoolean 값을 넣지 못해("Cannot coerce host var to type bit")
 * 참/거짓 칼럼은 SMALLINT(changeset cubrid/varsql_1.xml)로 두고 1 / 0 으로 읽고 쓴다.
 * </pre>
 */
public class CubridJdbcDelegate extends StdJDBCDelegate {

	@Override
	protected void setBytes(PreparedStatement ps, int index, ByteArrayOutputStream baos) throws SQLException {
		byte[] bytes = baos == null ? new byte[0] : baos.toByteArray();

		Blob blob = ps.getConnection().createBlob();
		blob.setBytes(1, bytes);
		ps.setBlob(index, blob);
	}

	@Override
	protected void setBoolean(PreparedStatement ps, int index, boolean val) throws SQLException {
		ps.setInt(index, val ? 1 : 0);
	}

	@Override
	protected boolean getBoolean(ResultSet rs, String columnName) throws SQLException {
		return rs.getInt(columnName) != 0;
	}

	@Override
	protected boolean getBoolean(ResultSet rs, int columnIndex) throws SQLException {
		return rs.getInt(columnIndex) != 0;
	}
}
