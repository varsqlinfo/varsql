package com.varsql.web.app.manager.service;

import org.springframework.stereotype.Service;

import com.varsql.web.app.user.service.BoardService;
import com.varsql.web.common.service.FileUploadService;
import com.varsql.web.repository.board.BoardCommentRepository;
import com.varsql.web.repository.board.BoardFileRepository;
import com.varsql.web.repository.board.BoardRepository;
import com.varsql.web.repository.code.CommonCodeRepository;

@Service
public class BoardMgmtService extends BoardService{

	public BoardMgmtService(BoardRepository boardEntityRepository, BoardCommentRepository boardCommentEntityRepository,
			BoardFileRepository boardFileEntityRepository, FileUploadService fileUploadService, CommonCodeRepository commonCodeRepository) {
		super(boardEntityRepository, boardCommentEntityRepository, boardFileEntityRepository, fileUploadService, commonCodeRepository);
		// TODO Auto-generated constructor stub
	}


}
