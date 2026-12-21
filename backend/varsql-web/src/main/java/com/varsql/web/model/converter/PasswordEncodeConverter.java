package com.varsql.web.model.converter;

import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Converter;

import com.varsql.web.util.PasswordUtils;

@Converter
public class PasswordEncodeConverter implements AttributeConverter<String, String> {
	
	@Override
	public String convertToDatabaseColumn(String attribute) {
		return PasswordUtils.encode(attribute);
	}
	
	@Override
	public String convertToEntityAttribute(String s) {
		return s;
	}
	
}