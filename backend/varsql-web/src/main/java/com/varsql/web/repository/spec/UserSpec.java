package com.varsql.web.repository.spec;
import java.util.ArrayList;
import java.util.List;

import jakarta.persistence.criteria.Predicate;

import org.springframework.data.jpa.domain.Specification;

import com.varsql.core.auth.AuthorityType;
import com.varsql.core.auth.AuthorityTypeImpl;
import com.varsql.web.constants.SecurityConstants;
import com.varsql.web.model.entity.user.UserEntity;

/**
 * -----------------------------------------------------------------------------
* @fileName		: UserSpec.java
* @desc		: user model specification
* @author	: ytkim
*-----------------------------------------------------------------------------
  DATE			AUTHOR			DESCRIPTION
*-----------------------------------------------------------------------------
*2020. 4. 20. 			ytkim			최초작성

*-----------------------------------------------------------------------------
 */
public class UserSpec extends DefaultSpec{

	public static Specification<UserEntity> userRoleNotIn(boolean isAdmin) {
		return (root, query, criteriaBuilder) -> {
			if(isAdmin) {
				return criteriaBuilder.not(root.get(UserEntity.USER_ROLE).in(AuthorityTypeImpl.ADMIN.name(), AuthorityTypeImpl.SYSTEM.name()));
			}else {
				return criteriaBuilder.not(root.get(UserEntity.USER_ROLE).in(AuthorityTypeImpl.ADMIN.name(), AuthorityTypeImpl.MANAGER.name(), AuthorityTypeImpl.SYSTEM.name()));
			}
		};
	}

    public static Specification<UserEntity> getUnameOrUid(String keyword) {
        return (root, query, cb) -> {
        	query.orderBy(cb.desc(root.get(UserEntity.REG_DT)), cb.desc(root.get(UserEntity.UNAME)));

        	// 검색어가 없으면 조건을 두지 않는다(이전에는 '%null%' 로 검색돼 목록이 비었다)
        	if(keyword == null || keyword.isBlank()) {
        		return cb.conjunction();
        	}

        	List<Predicate> predicate = new ArrayList<>();

        	predicate.add(cb.like(root.get(UserEntity.UNAME),contains(keyword.trim())));
        	predicate.add(cb.like(root.get(UserEntity.UID),contains(keyword.trim())));

            return cb.or(predicate.toArray(new Predicate[0]));
        };
    }

    public static Specification<UserEntity> getUid(String uid) {
    	return (root, query, criteriaBuilder) -> {
    		Predicate predicate = criteriaBuilder.equal(root.get(UserEntity.UID), uid);
    		return predicate;
    	};
    }

    public static Specification<UserEntity> managerCheck(String viewid) {
    	return Specification.where(getUserRole(AuthorityTypeImpl.MANAGER)).and(blockyn()).and(viewid(viewid));
    }

	public static Specification<UserEntity> likeUnameOrUid(AuthorityType userAuth, String name) {
        return Specification.where(getUserRole(userAuth)).and(getUnameOrUid(name));
    }

    public static Specification<UserEntity> likeUnameOrUid(boolean isAdmin, String name) {
    	return Specification.where(userRoleNotIn(isAdmin)).and(getUnameOrUid(name));
    }

    public static Specification<UserEntity> findUser(String name) {
    	return Specification.where(userRoleNotIn(true)).and(getUnameOrUid(name));
    }

    public static Specification<UserEntity> detailInfo(String uid) {
    	return Specification.where(getUid(uid));
    }

    // auth check
    private static Specification<UserEntity> getUserRole(AuthorityType userAuth ) {
    	return (root, query, criteriaBuilder) -> {
    		Predicate predicate = criteriaBuilder.equal(root.get(UserEntity.USER_ROLE), userAuth.getName());
    		return predicate;
    	};
    }

    private static Specification<UserEntity> viewid(String viewid) {
    	return (root, query, criteriaBuilder) -> {
    		return criteriaBuilder.equal(root.get(UserEntity.VIEWID), viewid);
    	};
	}

    private static Specification<UserEntity> blockyn() {
    	return (root, query, criteriaBuilder) -> {
    		return criteriaBuilder.isFalse(root.get(UserEntity.BLOCK_YN));
    	};
    }
}