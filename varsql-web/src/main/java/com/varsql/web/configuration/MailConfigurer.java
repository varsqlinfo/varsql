package com.varsql.web.configuration;

import java.util.Properties;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.JavaMailSenderImpl;

import com.varsql.core.configuration.beans.MailConfigBean;

@Configuration
public class MailConfigurer {
    
    @Bean
    public JavaMailSender getMailSender() {
        
        JavaMailSenderImpl mailSender = new JavaMailSenderImpl();
        
        MailConfigBean mailConfig = com.varsql.core.configuration.Configuration.getInstance().getMailConfigBean();
        
        mailSender.setHost(mailConfig.getHost());
        mailSender.setPort(mailConfig.getPort());
        mailSender.setUsername(mailConfig.getUsername());
        mailSender.setPassword(mailConfig.getPassword());
        
        Properties javaMailProperties = new Properties();
        
        javaMailProperties.put("mail.smtp.starttls.enable", mailConfig.getSmtpStarttlsEnable());
        javaMailProperties.put("mail.smtp.auth", mailConfig.getSmtpAuth());
        javaMailProperties.put("mail.transport.protocol", mailConfig.getTransportProtocol());
        javaMailProperties.put("mail.debug", mailConfig.getDebug());
 
        mailSender.setJavaMailProperties(javaMailProperties);
        
        return mailSender;
    }
}


