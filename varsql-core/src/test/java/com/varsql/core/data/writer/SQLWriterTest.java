package com.varsql.core.data.writer;

import java.io.FileOutputStream;
import java.io.IOException;
import java.util.HashMap;

import javax.xml.stream.XMLStreamException;

import org.junit.jupiter.api.Test;


class SQLWriterTest {
	private int loopCount = 1000; 
	private long totalTime =0; 
	
	
	void loopTest() throws XMLStreamException {
		for (int i = 0; i < loopCount; i++) {
			test();
		}
		
		System.out.println("totalTime : "+ totalTime);
		System.out.println("average totalTime : "+ totalTime/loopCount);
		System.out.println("totalTime : "+ (totalTime/loopCount/1000.0));
	}
	
	@Test
	void test() throws XMLStreamException {
		/*
		long start = System.currentTimeMillis();
		try(FileOutputStream fos = new FileOutputStream("c:/zzz/xmlHuge.xml");
				XMLWriter writer = new XMLWriter(fos,"test2222")){
			
			WriteMetadataInfo whi = new WriteMetadataInfo("testHeader");
			WriteMetadataInfo whi2 = new WriteMetadataInfo("testHeader2");
			
			whi.setHeaders("test","test1");
			whi.addMetedata("test", "aaa");
			whi.addMetedata("test222", new HashMap() {{
				put("ccc","11");
				put("ccc1","131");
				put("ccc2","141");
			}});
			

			whi2.addMetedata("tes333t", "33");
//			header.put("test", "1111");
//			header.put("test1", "222");
//			header.put("test2", "1133311");
			writer.addMetadata(whi, whi2);
			
			HashMap tmp; 
			for( int i =0 ;i <100; i++){
				tmp = new HashMap();
				
				tmp.put("NO1", i);
				tmp.put("NAME", "한글1 "+i);
				tmp.put("DATATYPE", "한글2 "+i);
				tmp.put("TYPENAME", "한글3 "+i);
				tmp.put("LENGTH", "aawefe"+i);
				tmp.put("NULLABLE", "aawefe"
						+ "test\nawef awfeawef && awefawef </test>"+i);
				tmp.put("COMMENT", "aawefe"+i);
				tmp.put("PRIMAY_KEY", "aawefe"+i);
				tmp.put("AUTO-INCREMENT", "aawefe"+i);
				tmp.put("DEFAULTVAL", "aawefe"+i);
				
				if(i !=0  && i %1000==0) {
					//System.out.println("csv row :" + i);
				}
				
				writer.addRow(tmp);
			}
			
			writer.write();
			
			//System.out.println("complete");
		} catch (IOException e) {
			// TODO Auto-generated catch block
			e.printStackTrace();
		}
		
		long end = System.currentTimeMillis();
		
		totalTime += (end - start);
		System.out.println("실행시간\t" + (end - start)/1000.0);
		*/
		
	}

}
