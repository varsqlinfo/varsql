package com.varsql.web.repository.db;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.support.QuerydslRepositorySupport;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

import com.querydsl.core.types.Projections;
import com.varsql.web.app.component.ConnectionInfoDTO;
import com.varsql.web.constants.ResourceConfigConstants;
import com.varsql.web.model.entity.db.DBConnectionEntity;
import com.varsql.web.model.entity.db.QDBConnectionEntity;
import com.varsql.web.model.entity.db.QDBTypeDriverEntity;
import com.varsql.web.model.entity.db.QDBTypeDriverProviderEntity;
import com.varsql.web.repository.DefaultJpaRepository;

@Repository
public interface DBConnectionEntityRepository extends DefaultJpaRepository, JpaRepository<DBConnectionEntity, String>, JpaSpecificationExecutor<DBConnectionEntity> , DBConnectionEntityCustom {
	public DBConnectionEntity findByVconnid(String vconnid);

	@Transactional(readOnly = true , value=ResourceConfigConstants.APP_TRANSMANAGER)
	public class DBConnectionEntityCustomImpl extends QuerydslRepositorySupport implements DBConnectionEntityCustom {

		public DBConnectionEntityCustomImpl() {
			super(DBConnectionEntity.class);
		}

		@Override
		public ConnectionInfoDTO findByConnInfo(String connid) {
			final QDBConnectionEntity dBConnectionEntity = QDBConnectionEntity.dBConnectionEntity;
			final QDBTypeDriverProviderEntity dBTypeDriverProviderEntity = QDBTypeDriverProviderEntity.dBTypeDriverProviderEntity;
			final QDBTypeDriverEntity dBTypeDriverEntity = QDBTypeDriverEntity.dBTypeDriverEntity;
			
			return from(dBConnectionEntity).innerJoin(dBTypeDriverProviderEntity).on(dBConnectionEntity.dbTypeDriverProvider.driverProviderId.eq(dBTypeDriverProviderEntity.driverProviderId))
			.innerJoin(dBTypeDriverEntity).on(dBTypeDriverProviderEntity.driverId.eq(dBTypeDriverEntity.driverId))
			.select(Projections.constructor(ConnectionInfoDTO.class, dBConnectionEntity, dBTypeDriverProviderEntity, dBTypeDriverEntity))
			.where(dBConnectionEntity.vconnid.eq(connid)).fetchOne();
			
		}

	}
}

interface DBConnectionEntityCustom {
	ConnectionInfoDTO findByConnInfo(@Param(DBConnectionEntity.VCONNID) String connid);
}